# FutebolAoVivo ⚽

Central mundial de partidas ao vivo, próximos jogos e resultados, com prioridade para competições e clubes brasileiros.

## Fontes de partidas

- API-Football (opcional, recomendada para ampliar a cobertura): consulta todos os jogos disponíveis para hoje e os próximos dois dias. O plano gratuito informa 100 requisições por dia e cobertura de mais de 1.200 ligas e copas. A cobertura de temporadas e dados ao vivo pode variar por competição.
- Football-Data.org (fallback): mantém a integração existente para as competições disponíveis no plano gratuito, como Champions League, Brasileirão Série A e principais ligas europeias.

As fontes são normalizadas, deduplicadas e ordenadas com partidas brasileiras primeiro.

## Configuração dos segredos

No GitHub, abra Settings → Secrets and variables → Actions.

1. Cadastre API_FOOTBALL_KEY com a chave gratuita obtida em https://dashboard.api-football.com/.
2. Mantenha FOOTBALL_DATA_TOKEN como fonte complementar/fallback, se já estiver configurado.
3. Nunca coloque chaves em arquivos, commits ou no HTML.

A chave API-Football é necessária para a cobertura mundial ampliada. Sem ela, o sistema continua usando Football-Data.org e sua cobertura mais restrita.

## Limite de consultas

O workflow executa uma vez por hora. Cada execução faz até três consultas API-Football (hoje, amanhã e depois de amanhã), totalizando até 72 consultas por dia, abaixo do limite publicado de 100 por dia. A consulta Football-Data.org é separada. O cron do GitHub Actions pode atrasar; não é um serviço de tempo real garantido.

## Canais de transmissão

Não há, nesta arquitetura gratuita, uma fonte pública confiável e irrestrita que forneça automaticamente a emissora brasileira de cada partida. O projeto não inventa canais.

Cadastre transmissões verificadas em canais.json. Exemplo:

```json
{
  "por_competicao": {
    "API:ID_DA_COMPETICAO": [
      {
        "nome": "Nome da emissora/plataforma",
        "url": "https://site-oficial-da-grade.example",
        "fonte": "https://link-oficial-que-confirma-a-transmissao.example",
        "confirmado": true
      }
    ]
  },
  "por_partida": {\n    "API:ID_DA_PARTIDA": []\n  }
}
```

A chave por competição é API:<ID> para API-Football ou FD:<código> para Football-Data.org. A chave por partida usa API:ID ou FD:ID, conforme o provedor, e permite exceções. A lista times_brasileiros_prioritarios em canais.json controla os clubes destacados, inclusive em torneios internacionais. Só marque confirmado como true quando a grade oficial confirmar a transmissão para o Brasil. Sem confirmação, a interface exibe Transmissão não confirmada.

Os direitos mudam por temporada, país e partida. Uma emissora que transmite uma competição não necessariamente transmite todos os jogos.

## Arquivos

- eventos.html: interface que lê o JSON público e atualiza a tela a cada 60 segundos.
- scripts/atualizar_eventos.mjs: coleta, normaliza, deduplica e ordena partidas.
- canais.json: cadastro de transmissões verificadas.
- .github/workflows/eventos.yml: atualiza e publica eventos.json na branch dados.

Dados publicados em:
https://raw.githubusercontent.com/sants2tech/FutebolAoVivo/dados/eventos.json

## Rodar localmente

Node.js 22 ou superior:

```bash
API_FOOTBALL_KEY="sua-chave" FOOTBALL_DATA_TOKEN="seu-token" node scripts/atualizar_eventos.mjs
```

Pelo menos uma das duas chaves deve estar configurada.
