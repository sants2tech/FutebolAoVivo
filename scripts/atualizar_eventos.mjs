import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const TOKEN = process.env.FOOTBALL_DATA_TOKEN;
const API = "https://api.football-data.org/v4/matches";
const OUTPUT = resolve("out/eventos.json");
const DAY = 24 * 60 * 60 * 1000;

if (!TOKEN) {
  console.error("Configuração ausente: defina o segredo FOOTBALL_DATA_TOKEN.");
  process.exit(1);
}

function dateOnly(date) {
  return date.toISOString().slice(0, 10);
}

function safeText(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function estimateMinute(utcDate, status, now = Date.now()) {
  if (status === "PAUSED") return "HT";
  const start = Date.parse(utcDate);
  if (!Number.isFinite(start)) return null;
  const elapsed = Math.floor((now - start) / 60000);
  if (elapsed < 0) return null;
  return Math.min(elapsed, 120);
}

function normalize(match, channels, now) {
  const status = match.status;
  let state = "encerrado";
  if (status === "IN_PLAY" || status === "PAUSED" || status === "EXTRA_TIME" || status === "PENALTY_SHOOTOUT") {
    state = "ao_vivo";
  } else if (status === "TIMED" || status === "SCHEDULED") {
    state = "em_breve";
  }

  const competitionCode = safeText(match.competition?.code);
  const configuredChannels = Array.isArray(channels[competitionCode]) ? channels[competitionCode] : [];
  const minute = state === "ao_vivo" ? estimateMinute(match.utcDate, status, now) : null;
  const fullTime = match.score?.fullTime ?? {};
  const homeScore = Number.isInteger(fullTime.home) ? fullTime.home : null;
  const awayScore = Number.isInteger(fullTime.away) ? fullTime.away : null;

  return {
    id: String(match.id),
    competition: {
      name: safeText(match.competition?.name, "Competição"),
      code: competitionCode,
      emblem: safeText(match.competition?.emblem)
    },
    home: {
      name: safeText(match.homeTeam?.shortName || match.homeTeam?.name, "Mandante"),
      crest: safeText(match.homeTeam?.crest)
    },
    away: {
      name: safeText(match.awayTeam?.shortName || match.awayTeam?.name, "Visitante"),
      crest: safeText(match.awayTeam?.crest)
    },
    status: state,
    statusOriginal: safeText(status),
    minute,
    utcDate: match.utcDate,
    score: { home: homeScore, away: awayScore },
    channels: configuredChannels.filter(item => item && typeof item.nome === "string").map(item => ({
      nome: item.nome.slice(0, 80),
      url: typeof item.url === "string" && /^https:\/\//i.test(item.url) ? item.url : ""
    }))
  };
}

async function main() {
  const now = Date.now();
  const from = dateOnly(new Date(now - DAY));
  const to = dateOnly(new Date(now + 2 * DAY));
  const url = new URL(API);
  url.searchParams.set("dateFrom", from);
  url.searchParams.set("dateTo", to);

  const response = await fetch(url, {
    headers: { "X-Auth-Token": TOKEN },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    console.error(`Football-Data respondeu HTTP ${response.status}. O arquivo anterior será preservado.`);
    process.exit(1);
  }

  const payload = await response.json();
  if (!payload || !Array.isArray(payload.matches)) {
    console.error("Resposta inesperada da API; o arquivo anterior será preservado.");
    process.exit(1);
  }

  const channels = JSON.parse(await readFile(resolve("canais.json"), "utf8"));
  const eventos = payload.matches
    .filter(match => match && match.id && match.utcDate && Object.hasOwn(channels, safeText(match.competition?.code)))
    .map(match => normalize(match, channels, now))
    .sort((a, b) => Date.parse(a.utcDate) - Date.parse(b.utcDate));

  const document = {
    atualizado: new Date(now).toISOString(),
    intervalo: { de: from, ate: to },
    fonte: "Football-Data.org",
    eventos
  };

  await mkdir(dirname(OUTPUT), { recursive: true });
  const temporary = OUTPUT + ".tmp";
  await writeFile(temporary, JSON.stringify(document, null, 2) + "\n", "utf8");
  await rename(temporary, OUTPUT);
  console.log(`Atualização concluída: ${eventos.length} partidas entre ${from} e ${to}.`);
}

main().catch(error => {
  console.error("Falha na atualização; o último JSON válido foi preservado.", error?.name || "Erro");
  process.exit(1);
});
