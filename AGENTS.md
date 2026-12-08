# Temple of Dreams — Regras para Agentes (Antigravity)

## Visão Geral
**Temple of Dreams** é um RPG de navegador focado em campanhas solo (modelado desde o início para suportar multiplayer ao vivo no futuro), multi-sistema (começando por D&D 2024 / SRD 5.2), com motor de regras determinístico no backend e Mestre IA atuando como narrador e juiz criativo via *Tool Calling*.

## Stack & Estrutura do Monorepo
- **Gerenciador:** `pnpm` + `Turborepo`
- **Backend (`apps/api`):** NestJS, TypeScript, Drizzle ORM, PostgreSQL 16 (`pgvector`), Redis 7 (+ BullMQ no M3), Vercel AI SDK + SSE (evoluindo para WebSockets + Redis Pub/Sub no M4).
- **Frontend (`apps/web`):** Next.js (App Router), React, Tailwind CSS, `shadcn/ui` (+ `react-konva` no M4).
- **Identidade Visual:** Paleta Carvão Quente, Ouro Envelhecido, Verdigris e Marfim, documentada em `docs/design-system.md`.
- **Pacotes internos (`@temple-of-dreams/*`):**
  - `packages/core-engine`: motor agnóstico puro (parser de dados, máquina de estados de turno, interface `RulesetPlugin`). Sem dependências de banco ou HTTP.
  - `packages/ruleset-dnd2024`: implementação do D&D 2024 (SRD 5.2), schemas Zod da ficha, cálculos de combate e compêndio base.
  - `packages/shared`: contratos Zod, DTOs e tipos de eventos compartilhados entre `api` e `web`.

## Regras Arquiteturais Inegociáveis
1. **Fronteira de Domínio:** Nunca coloque cálculos de regras de RPG (CA, dano, modificadores, testes de resistência, iniciativa, economia de ações, distâncias/alcances espaciais) em componentes React (`apps/web`) ou controllers NestJS. Toda regra mecânica e matemática espacial vive em `packages/core-engine` ou `packages/ruleset-*`.
2. **Backend como Fonte Única da Verdade:** A IA nunca altera HP, inventário, espaços de magia, ouro, condições ou posições em mapa diretamente. A IA recebe fatos já traduzidos pelo backend, propõe testes/ações/movimentos estruturados via *Tool Calling*, e o backend valida, executa a regra e devolve o resultado exato para narração.
3. **Auto-Save Transacional:** Toda ação que altera o estado da campanha deve rodar em uma única transação SQL: atualizar o estado vivo + inserir registro imutável em `campaign_events` (incrementando `seq`) + incrementar `campaigns.version` (*Optimistic Locking*).
4. **Multiplayer-Ready desde o Dia 1:** Nunca associe campanhas diretamente a um único `user_id` ou `character_id`. Sempre valide permissões via `campaign_members` e controle de ficha via `characters.controlled_by_user_id`.
5. **Persistência de Estados Intermediários:** Ações que aguardam rolagem ou escolha do jogador devem persistir `turn_phase = 'AWAITING_ROLL'` e o payload em `campaigns.pending_interaction` para sobreviver a recarregamentos de página (F5) ou troca de dispositivo.
6. **Contratos Compartilhados:** Toda entrada/saída da API e todo schema de *Tool Calling* da IA deve ser validado com `Zod` definido em `@temple-of-dreams/shared` ou no respectivo `ruleset`.

## Padrões de Qualidade e Testes
- Toda alteração em `packages/core-engine` ou `packages/ruleset-dnd2024` exige testes unitários em `Vitest` cobrindo casos normais e de borda (ex.: vantagem/desvantagem, crítico, falha crítica, condições, zero HP).
- Não considere uma tarefa concluída sem rodar `pnpm test`, `pnpm lint` e `pnpm typecheck` sem erros.
- Leia `docs/architecture.md` e `docs/roadmap.md` para contexto arquitetural e escopo do marco atual (M0–M4).
- Leia `docs/database-schema.md` antes de criar ou alterar qualquer migration do Drizzle.
- Leia `docs/ruleset-contract.md` antes de expandir o motor de regras.
- Leia `docs/ai-gm-protocol.md` e `docs/token-optimization.md` antes de alterar prompts, contexto ou ferramentas do Mestre IA.