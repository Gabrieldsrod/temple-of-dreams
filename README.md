# Temple of Dreams

RPG de navegador focado em campanhas solo (*multiplayer-ready* desde o dia 1), multi-sistema (iniciando por **D&D 2024 / SRD 5.2**), com motor de regras determinístico no backend, sistema unificado de mapas, compêndio estruturado e Mestre IA atuando como narrador e juiz criativo via *Tool Calling*.

## Stack
- **Monorepo:** `pnpm` + `Turborepo` (TypeScript)
- **Backend (`apps/api`):** NestJS, Drizzle ORM, PostgreSQL 16 (`pgvector`), Redis 7 (+ BullMQ), Vercel AI SDK, SSE (evoluindo para WebSockets + Redis Pub/Sub)
- **Frontend (`apps/web`):** Next.js (App Router), React, Tailwind CSS, `shadcn/ui` (+ `react-konva` no M4)
- **Contratos & Testes:** Zod + Vitest

## Estrutura do Monorepo
```text
temple-of-dreams/
├── apps/
│   ├── api/                  # NestJS (REST + SSE, Drizzle ORM, Orquestrador IA)
│   └── web/                  # Next.js (App Router, Tailwind CSS, shadcn/ui)
├── packages/
│   ├── core-engine/          # @temple-of-dreams/core-engine (motor agnóstico puro)
│   ├── ruleset-dnd2024/      # @temple-of-dreams/ruleset-dnd2024 (cartucho D&D 2024)
│   └── shared/               # @temple-of-dreams/shared (contratos Zod, DTOs e eventos)
└── docs/                     # Arquitetura, schema, contratos, protocolo IA e roadmap
```

## Setup Local
1. Copie o arquivo de variáveis de ambiente:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Suba PostgreSQL 16 (`pgvector`) e Redis 7:
   ```powershell
   docker compose up -d
   ```
3. Instale as dependências e rode os checks:
   ```powershell
   pnpm install
   pnpm build
   pnpm test
   pnpm lint
   pnpm typecheck
   ```
4. Inicie o ambiente de desenvolvimento (`api` na porta `3001` e `web` na `3000`):
   ```powershell
   pnpm dev
   ```

## Documentação
- [Regras para Agentes](AGENTS.md)
- [Arquitetura do Sistema](docs/architecture.md)
- [Schema do Banco de Dados](docs/database-schema.md)
- [Contrato Multi-Sistema (`RulesetPlugin`)](docs/ruleset-contract.md)
- [Protocolo do Mestre IA](docs/ai-gm-protocol.md)
- [Plano de Consumo Otimizado de Tokens](docs/token-optimization.md)
- [Roadmap Consolidado (M0–M4)](docs/roadmap.md)
