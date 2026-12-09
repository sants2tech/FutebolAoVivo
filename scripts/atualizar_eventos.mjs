import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const FD_TOKEN = process.env.FOOTBALL_DATA_TOKEN;
const AF_KEY = process.env.API_FOOTBALL_KEY;
const FD_API = "https://api.football-data.org/v4/matches";
const AF_API = "https://v3.football.api-sports.io/fixtures";
const OUTPUT = resolve("out/eventos.json");
const DAY = 86400000;
const TZ = "America/Sao_Paulo";

function dateOnly(date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
function textValue(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}
function canonicalName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function safeHttps(value) {
  if (typeof value !== "string") return "";
  try { return new URL(value).protocol === "https:" ? value : ""; }
  catch { return ""; }
}
function channelsFor(config, keys, fixtureId) {
  const exact = config.por_partida?.[String(fixtureId)];
  const byCompetition = keys.map(key => config.por_competicao?.[key] ?? config[key]).find(Array.isArray);
  const list = Array.isArray(exact) ? exact : (Array.isArray(byCompetition) ? byCompetition : []);
  return list.filter(item => item && typeof item.nome === "string").map(item => ({
    nome: item.nome.trim().slice(0, 80),
    url: safeHttps(item.url),
    fonte: typeof item.fonte === "string" ? item.fonte.slice(0, 300) : "",
    confirmado: item.confirmado === true
  }));
}
function normalizeApiFootball(item, config) {
  const f = item.fixture || {}, l = item.league || {}, h = item.teams?.home || {}, a = item.teams?.away || {};
  const raw = textValue(f.status?.short, "NS");
  const live = ["1H", "HT", "2H", "ET", "BT", "P", "LIVE"].includes(raw);
  const upcoming = ["NS", "TBD", "PST"].includes(raw);
  const id = f.id;
  const channels = channelsFor(config, ["API:" + l.id, "AF:" + l.id], "API:" + id);
  return {
    id: "af-" + id, provider: "API-Football", providerId: String(id),
    competition: { name: textValue(l.name, "Competição"), code: "API:" + String(l.id || ""), country: textValue(l.country), emblem: textValue(l.logo) },
    home: { name: textValue(h.name, "Mandante"), crest: textValue(h.logo) },
    away: { name: textValue(a.name, "Visitante"), crest: textValue(a.logo) },
    status: live ? "ao_vivo" : upcoming ? "em_breve" : "encerrado",
    statusOriginal: raw, statusDetail: textValue(f.status?.long),
    minute: live ? (raw === "HT" ? "HT" : (Number.isFinite(f.status?.elapsed) ? f.status.elapsed : null)) : null,
    utcDate: f.date,
    score: { home: Number.isInteger(item.goals?.home) ? item.goals.home : null, away: Number.isInteger(item.goals?.away) ? item.goals.away : null },
    channels, channelStatus: channels.some(channel => channel.confirmado) ? "confirmado" : "nao_confirmado"
  };
}
function normalizeFootballData(item, config) {
  const raw = item.status, code = textValue(item.competition?.code);
  const live = ["IN_PLAY", "PAUSED", "EXTRA_TIME", "PENALTY_SHOOTOUT"].includes(raw);
  const upcoming = ["TIMED", "SCHEDULED"].includes(raw);
  const channels = channelsFor(config, ["FD:" + code, code], "FD:" + item.id);
  return {
    id: "fd-" + item.id, provider: "Football-Data.org", providerId: String(item.id),
    competition: { name: textValue(item.competition?.name, "Competição"), code: "FD:" + code, country: textValue(item.area?.name), emblem: textValue(item.competition?.emblem) },
    home: { name: textValue(item.homeTeam?.shortName || item.homeTeam?.name, "Mandante"), crest: textValue(item.homeTeam?.crest) },
    away: { name: textValue(item.awayTeam?.shortName || item.awayTeam?.name, "Visitante"), crest: textValue(item.awayTeam?.crest) },
    status: live ? "ao_vivo" : upcoming ? "em_breve" : "encerrado",
    statusOriginal: textValue(raw), minute: live && raw === "PAUSED" ? "HT" : null, utcDate: item.utcDate,
    score: { home: Number.isInteger(item.score?.fullTime?.home) ? item.score.fullTime.home : null, away: Number.isInteger(item.score?.fullTime?.away) ? item.score.fullTime.away : null },
    channels, channelStatus: channels.some(channel => channel.confirmado) ? "confirmado" : "nao_confirmado"
  };
}
async function getJson(url, headers, label) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(label + " HTTP " + response.status);
  return response.json();
}
async function apiFootball(now, config) {
  if (!AF_KEY) return [];
  const queries = [0, 1, 2].map(offset => new URLSearchParams({
    date: dateOnly(new Date(now.getTime() + offset * DAY)),
    timezone: TZ
  }));
  const matches = new Map();
  for (const query of queries) {
    const payload = await getJson(AF_API + "?" + query, { "x-apisports-key": AF_KEY }, "API-Football");
    if (payload?.errors && Object.keys(payload.errors).length) throw new Error("API-Football: " + JSON.stringify(payload.errors).slice(0, 250));
    if (!Array.isArray(payload?.response)) throw new Error("Resposta inválida da API-Football");
    for (const item of payload.response) if (item?.fixture?.id && item.fixture.date) matches.set(String(item.fixture.id), normalizeApiFootball(item, config));
  }
  console.log("API-Football: " + matches.size + " partidas.");
  return [...matches.values()];
}
async function footballData(now, config) {
  if (!FD_TOKEN) return [];
  const url = new URL(FD_API);
  url.searchParams.set("dateFrom", dateOnly(new Date(now.getTime() - DAY)));
  url.searchParams.set("dateTo", dateOnly(new Date(now.getTime() + 2 * DAY)));
  const payload = await getJson(url, { "X-Auth-Token": FD_TOKEN }, "Football-Data.org");
  if (!Array.isArray(payload?.matches)) throw new Error("Resposta inválida da Football-Data.org");
  const allowed = new Set(["CL", "BSA", "PL", "PD", "SA", "BL1", "FL1", "WC"]);
  const matches = payload.matches.filter(item => item?.id && allowed.has(textValue(item.competition?.code))).map(item => normalizeFootballData(item, config));
  console.log("Football-Data.org: " + matches.length + " partidas.");
  return matches;
}
function sortBrazilFirst(a, b, brazilTeams) {
  const isBrazil = event => ["brazil", "brasil"].includes((event.competition?.country || "").toLowerCase())
    || brazilTeams.has(canonicalName(event.home?.name))
    || brazilTeams.has(canonicalName(event.away?.name));
  if (isBrazil(a) !== isBrazil(b)) return isBrazil(a) ? -1 : 1;
  return Date.parse(a.utcDate) - Date.parse(b.utcDate);
}
async function main() {
  const now = new Date();
  const config = JSON.parse(await readFile(resolve("canais.json"), "utf8"));
  const brazilTeams = new Set((config.times_brasileiros_prioritarios || []).map(canonicalName));
  const results = await Promise.allSettled([apiFootball(now, config), footballData(now, config)]);
  const matches = [], failures = [];
  for (const result of results) {
    if (result.status === "fulfilled") matches.push(...result.value);
    else failures.push(result.reason?.message || "Falha desconhecida");
  }
  const unique = new Map();
  for (const match of matches) {
    const key = [canonicalName(match.home.name), canonicalName(match.away.name), new Date(match.utcDate).toISOString().slice(0, 16)].join("|");
    if (!unique.has(key)) unique.set(key, match);
  }
  const events = [...unique.values()].sort((a, b) => sortBrazilFirst(a, b, brazilTeams));
  if (!events.length) {
    console.error("Nenhuma fonte retornou partidas.", failures.join(" | "));
    process.exit(1);
  }
  const document = {
    atualizado: now.toISOString(), fusoHorario: TZ,
    fontes: [...(AF_KEY ? ["API-Football"] : []), ...(FD_TOKEN ? ["Football-Data.org"] : [])],
    observacoes: [
      "Cobertura e dados ao vivo dependem da competição e dos limites dos planos gratuitos.",
      "Canais só são exibidos quando cadastrados com confirmação e fonte verificável."
    ],
    falhasFontes: failures, eventos: events
  };
  await mkdir(dirname(OUTPUT), { recursive: true });
  const temporary = OUTPUT + ".tmp";
  await writeFile(temporary, JSON.stringify(document, null, 2) + String.fromCharCode(10), "utf8");
  await rename(temporary, OUTPUT);
  console.log("Atualização concluída: " + events.length + " partidas.");
}
main().catch(error => {
  console.error("Falha na atualização; o último JSON válido foi preservado.", error?.message || "Erro");
  process.exit(1);
});
