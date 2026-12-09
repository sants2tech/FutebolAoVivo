# FutebolAoVivo ⚽

Central de partidas ao vivo e próximos jogos, com visual escuro inspirado na experiência do SantsTVPlus. Projeto independente, sem frameworks e sem dependências npm.

## Como funciona

- `eventos.html`: interface responsiva; lê os dados publicados na branch `dados` e atualiza a tela a cada 60 segundos.
- `scripts/atualizar_eventos.mjs`: consulta a API Football-Data.org, normaliza partidas e grava `out/eventos.json`.
- `canais.json`: associação manual de competições a canais. O projeto não inventa emissoras nem links.
- `.github/workflows/eventos.yml`: executa a atualização a cada cinco minutos e publica somente `eventos.json` na branch `dados`.

## Configuração obrigatória

1. Crie ou gere um token novo no Football-Data.org. Se um token anterior foi compartilhado em conversa ou local público, revogue-o.
2. No GitHub, abra **Settings → Secrets and variables → Actions → New repository secret**.
3. Cadastre o nome `FOOTBALL_DATA_TOKEN` e cole o token no campo de valor. Não coloque o token em arquivos, commits ou mensagens.
4. Abra **Actions → Atualizar eventos → Run workflow** para executar a primeira coleta manual.

O workflow usa o segredo somente no ambiente do script. O token nunca é gravado no JSON.

## Canais

Edite `canais.json` e informe os nomes das emissoras para cada competição. Exemplo:

```json
{
  "PL": [{ "nome": "Nome da emissora", "url": "https://exemplo.com" }]
}
```

Deixe uma lista vazia quando não houver associação confirmada. A página só exibe canais configurados; ela não fornece streams.

## Dados e limitações

- A API gratuita do Football-Data.org tem cobertura limitada por competição/plano. Nem todas as ligas, partidas ou estatísticas ao vivo estarão disponíveis.
- O minuto é estimado a partir do horário de início quando a API não informa o minuto; o intervalo é mostrado como HT quando o status é `PAUSED`.
- O cron do GitHub Actions pode atrasar e não é um serviço de tempo real garantido.
- Se a API falhar ou o token estiver ausente, o script encerra com erro e preserva o último JSON válido.
- O arquivo público de dados fica em `https://raw.githubusercontent.com/sants2tech/FutebolAoVivo/dados/eventos.json`.

## Rodar localmente

Requer Node.js 20 ou superior:

```bash
FOOTBALL_DATA_TOKEN="seu_token" node scripts/atualizar_eventos.mjs
```

Abra `eventos.html` por um servidor HTTP local para testar. A página também tenta `./out/eventos.json` como fallback local.

## Competições configuradas

`CL` Champions League, `BSA` Brasileirão Série A, `PL` Premier League, `PD` La Liga, `SA` Serie A (Itália), `BL1` Bundesliga, `FL1` Ligue 1 e `WC` Copa do Mundo. A disponibilidade real depende do plano e da temporada da API.
