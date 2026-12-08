# Temple of Dreams — Roadmap Consolidado (M0–M4)

Visão consolidada das entregas de ponta a ponta do **Temple of Dreams**, incorporando o sistema unificado de **Mapas** (Exploração, Zonas e Grid 2D Tático) e o **Compêndio / Importação Privada de Livros**.

---

## Base Definida & Direção Visual
- **Stack:** Monorepo TypeScript (`pnpm` + `Turborepo`), **NestJS + Drizzle ORM + PostgreSQL 16 (`pgvector`) + Redis 7** no backend, **Next.js (App Router) + React + Tailwind CSS + `shadcn/ui`** no frontend, **Zod** para contratos e **Vitest** para testes.
- **Pacotes internos (`@temple-of-dreams/*`):** `core-engine`, `ruleset-dnd2024` e `shared`.
- **Referência Visual (Stitch):** Mesa de Jogo em *Split View* (3 colunas) com paleta **Carvão Quente**, **Ouro Envelhecido**, **Verdigris** e **Marfim** (**sem roxo**).

---

## M0 — Fundação *(Etapa Atual)*
**Objetivo:** deixar repositório, monorepo, banco e tokens visuais rodando de ponta a ponta antes de escrever regras completas de RPG.

| # | Entrega | Critério de Aceite |
| :--- | :--- | :--- |
| **0.1** | **GitHub & Board** | Repositório `temple-of-dreams` criado + GitHub Projects (colunas Kanban, Milestones M0–M4 e Labels). |
| **0.2** | **Docs na `main`** | `AGENTS.md` e `docs/*` versionados, já atualizando `database-schema.md` com `maps` e `compendium_entries`. |
| **0.3** | **Docker Local** | `docker compose up -d` com Postgres (`pgvector`) e Redis `healthy` + `.env.example` na raiz. |
| **0.4** | **Monorepo Base** | `pnpm` + `Turborepo` com `apps/api` (NestJS + `GET /health` e CORS), `apps/web` (Next.js) e pacotes `core-engine`, `ruleset-dnd2024` e `shared` (Zod + Vitest). |
| **0.5** | **Banco & Migrations** | Drizzle ORM configurado em `apps/api`, extensão `vector` ativa e migration inicial aplicada com todas as 11 tabelas (incluindo `maps` e `compendium_entries`). |
| **0.6** | **Tokens Visuais** | Paleta e tipografia do Stitch salvas em `docs/design-system.md` e aplicadas no `apps/web` (Tailwind + `shadcn/ui`), exibindo status `OK` da API. |

---

## M1 — Motor de Regras & D&D 2024 (Núcleo Determinístico)
**Objetivo:** construir a lógica pura do jogo 100% testada antes de ligar na UI ou na IA.

- **`core-engine` — Parser e Rolador de Dados:** Suporte a expressões (`1d20`, `2d20kh1`, `2d20kl1`, `4d6kh3`, críticos/falhas críticas e modificadores) com testes unitários no Vitest.
- **`core-engine` — Contrato Multi-Sistema:** Interface `RulesetPlugin` padrão para plugar novos sistemas no futuro sem alterar o núcleo.
- **`core-engine` — Máquina de Estados de Turno e Combate:** Transições de `turn_phase` (`FREE_PLAY`, `AWAITING_ROLL`, `COMBAT_ACTIVE`, `AI_GENERATING`), fila de iniciativa, rodadas e economia de ações.
- **`ruleset-dnd2024` — Schema da Ficha (Zod):** Atributos, modificadores, proficiência, perícias, resistências, HP, CA, espaços de magia, inventário e condições.
- **`ruleset-dnd2024` — Motor de Cálculos & Primitivas:** Cálculo de CA, ataques, CD de magias, descansos curto/longo, ações determinísticas de inventário/equipar (armadura, escudo, armas, consumíveis e moedas), fluxo base de **Level-Up** (XP/Milestone) e primitivas mecânicas (`MELEE_ATTACK`, `RANGED_ATTACK`, `SAVING_THROW`, `APPLY_CONDITION`, `STAT_MODIFIER`).
- **`ruleset-dnd2024` — Seed Enxuto do SRD 5.2:** Arquivo `seed-srd-mini.json` (4 classes, 4 espécies, equipamento básico, ~20 magias e ~10 monstros nível 1–3) para validar criação de personagem e combates.
- **`shared` — Contratos de Comandos e Eventos:** Schemas Zod compartilhados entre `api` e `web` (`SubmitAction`, `RollDice`, `PLAYER_INTENT`, `DICE_ROLLED`, `STATE_MUTATED`).

---

## M2 — Mesa Solo, Auto-Save & Mapa de Exploração (MVP Jogável sem IA)
**Objetivo:** criar ficha, iniciar aventura pronta, explorar no mapa, rolar dados e dar F5 sem perder nada.

- **`api` — Autenticação Base:** Cadastro, login e sessão ligados à tabela `users`.
- **`api` — Blueprints, Campanhas e Fichas:** Seed de 1 aventura oficial pronta (com mapa inicial), criação de campanha já registrando `campaign_members` (`HOST`) e `sessions` (#1), e endpoints de criação/validação de fichas (`characters`).
- **`api` — Pipeline Transacional de Auto-Save:** Execução atômica por jogada (atualiza estado vivo + grava em `campaign_events` com `seq` + incrementa `campaigns.version` com *Optimistic Locking*).
- **`api` — Recuperação Anti-F5 & Controle de Ritmo:** Endpoint `GET /campaigns/:id/state` restaurando ficha, cena (`world_clock` para dia/período e regra de descansos), `turn_phase`, `pending_interaction` e combate ativo, além de suporte a **desfazer última jogada** (rollback de 1 turno via `campaign_events`) e balanceamento solo (suporte opcional a mini-party ou 1 *Sidekick* simplificado).
- **`web` — Hub de Campanhas & Criador de Fichas:** Listagem de campanhas/aventuras prontas e passo a passo guiado do D&D 2024 com toggle para *Modo Livre (Homebrew)*.
- **`web` — Mesa em Split View + Mapa Nível 1:** Layout de 3 colunas (Ficha Rápida, Palco Central com **Mapa de Exploração por pinos/nós** + Diário Narrativo, e Painel de Combate) com rolador interativo (*Pending Roll*) e controle manual de combate.

---

## M3 — Mestre IA Híbrido, Memória em 3 Camadas, Compêndio SRD & Zonas
**Objetivo:** integrar o LLM como narrador e juiz criativo sem alucinação de regras ou de estado.

- **`api` — Camada LLM, Roteamento de Modelos & Streaming:** Integração via Vercel AI SDK com streaming de narração em tempo real por **SSE**, roteamento de modelos (modelo rápido/econômico para `adjudicate_intent` e extração de Lorebook; modelo mais criativo para `narrate_outcome`), controle de uso de tokens e canal **OOC (*Out-of-Character*)** para corrigir interpretações do Mestre IA sem quebrar a narrativa.
- **`api` — Adjudicação em 3 Etapas (*Tool Calling*) & Diretor de Pacing:** Ferramentas validadas por Zod (`request_skill_check`, `request_attack`, `apply_scene_tag`, `move_to_zone`, `start_encounter`, `grant_loot_or_xp`). A IA propõe a regra a partir da interpretação do jogador, usa o progresso de nós/objetivos ativos do Blueprint para conduzir o ritmo até o clímax, o backend valida/rola e a IA narra o resultado real.
- **`api` — Memória em 3 Camadas & Registro Causal de Feitos (`DEED`):** *Context Builder* combinando (1) Snapshot enxuto de ficha/combate/mapa, (2) Lorebook + **histórico causal de escolhas e consequências do jogador** (`world_entities` com `entity_type = 'DEED'`, vínculos `related_entity_ids`, reputação de facções e ganchos `DORMANT -> TRIGGERED` puxados deterministicamente por SQL) e (3) Busca semântica (`pgvector`) em memórias antigas e em `compendium_entries`.
- **`api` — Workers Assíncronos (Redis + BullMQ):** Extração automática de fatos e feitos relevantes (`DEED`) para o Lorebook e geração do resumo *"Anteriormente em..."* (`sessions.recap_summary`) ao encerrar cenas/sessões.
- **`ruleset-dnd2024` — ETL Completo do SRD 5.2:** Script automatizado para importar e validar o bestiário, magias e itens completos do SRD em `compendium_entries`.
- **`core-engine` + `web` — Mapas de Zonas (Nível 2) + Geração em JSON:** Combate por zonas conectadas com tokens e *Tags de Cena* vinculadas, permitindo que a IA gere plantas estruturadas de novas salas em JSON validado.
- **`web` — Lorebook, Crônica de Escolhas e Gestão de Sessões:** Abas visuais para consultar NPCs/quests descobertos, **histórico de feitos relevantes do jogador que moldaram o mundo** e encerrar/retomar sessões com recap.

---

## M4 — Expansão: Fork de Histórias, Grid 2D Tático, PDFs & Multiplayer
**Objetivo:** evoluir o MVP solo para a plataforma completa de longo prazo.

- **Editor e Fork de Blueprints:** Clonar aventuras prontas (`parent_blueprint_id`) para editar vilões, NPCs e mapas, além de criar campanhas do zero com assistente guiado.
- **Companheiros (*Sidekicks*) Avançados e Relógios de Ameaça (*Clocks*):** Recrutamento e progressão completa de aliados (controle manual ou IA) e contadores de progresso do mundo.
- **Checkpoints e Ramificações:** Snapshots por sessão via `campaign_events` para voltar no tempo e testar outros caminhos.
- **Battlemap em Grid 2D Tático (`react-konva`):** Tokens arrastáveis, régua (`1 quadrado = 1,5m`), áreas de magia, *fog of war*, matemática espacial no `core-engine` (alcance, cobertura, *A*\*) traduzida para o Mestre IA e suporte a fundos gerados por imagem/upload.
- **Importador Privado de Livros/PDFs:** Upload de PDF pessoal → extração por bloco → estruturação via LLM + Zod → revisão visual → salvo em `compendium_entries` com `owner_id`.
- **Multiplayer ao Vivo:** Convites em `campaign_members` (incluindo entrada no meio da campanha criando ficha ou assumindo *Sidekick*) e migração de SSE para **WebSockets + Redis Pub/Sub**.
- **Segundo Cartucho de Sistema:** Implementação de um novo `packages/ruleset-*` (ex.: *Call of Cthulhu*, *Pathfinder* ou *Ordem Paranormal*) validando a independência do `core-engine`.
