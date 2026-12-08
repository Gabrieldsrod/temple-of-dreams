# Temple of Dreams — Schema do Banco de Dados (PostgreSQL 16 + pgvector)

> **Pré-requisito na migration inicial:** `CREATE EXTENSION IF NOT EXISTS vector;`
> **Banco local:** `temple_of_dreams`
> **Convenção:** UUIDv7 (ou UUIDv4) como chave primária (`id`), timestamps com fuso (`timestamptz`), e colunas flexíveis multi-sistema em `jsonb` validadas via Zod na camada de aplicação.

---

## 1. `users`
Contas de jogadores.
- `id` (uuid, PK)
- `email` (text, unique, not null)
- `display_name` (text, not null)
- `password_hash` (text, nullable — suporta OAuth futuro)
- `created_at` (timestamptz, default now)

## 2. `blueprints`
Modelos de aventuras prontas, customizadas ou adaptadas (*fork*).
- `id` (uuid, PK)
- `author_id` (uuid, FK -> `users.id`, nullable para oficiais)
- `parent_blueprint_id` (uuid, FK -> `blueprints.id`, nullable — preenchido quando é um fork)
- `ruleset_id` (text, not null — ex.: `'dnd-2024'`)
- `title` (text, not null)
- `premise` (text, not null)
- `is_official` (boolean, default false)
- `is_public` (boolean, default false)
- `structure` (jsonb, not null — nós de trama, locais iniciais, NPCs base, ganchos, tabelas de encontro e `initial_maps`: lista opcional de mapas base clonados para a tabela `maps` ao instanciar ou fazer *fork* de uma campanha)
- `created_at` / `updated_at` (timestamptz)

## 3. `campaigns`
Instância jogável de uma campanha (estado vivo + máquina de estados do turno).
- `id` (uuid, PK)
- `blueprint_id` (uuid, FK -> `blueprints.id`, nullable)
- `ruleset_id` (text, not null — ex.: `'dnd-2024'`)
- `title` (text, not null)
- `status` (text, not null — `'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED'`)
- `turn_phase` (text, not null — `'FREE_PLAY' | 'AWAITING_ROLL' | 'COMBAT_ACTIVE' | 'AI_GENERATING'`)
- `pending_interaction` (jsonb, nullable — rolagem ou escolha pendente para sobreviver a F5)
- `scene_state` (jsonb, not null — `{ location_id, description, tags: string[], clocks: [], world_clock?: { day: number, time_of_day: string }, active_plot_nodes?: string[], active_map_id: uuid | null, party_position?: { node_id?: string, zone_id?: string, x?: number, y?: number } }`)
- `last_seq` (integer, not null, default 0 — último número sequencial de `campaign_events`)
- `version` (integer, not null, default 1 — controle de concorrência otimista)
- `created_at` / `updated_at` (timestamptz)

## 4. `campaign_members`
Controle de participantes (solo = 1 registro `HOST`; multiplayer = N registros).
- `campaign_id` (uuid, FK -> `campaigns.id`, on delete cascade)
- `user_id` (uuid, FK -> `users.id`, on delete cascade)
- `role` (text, not null — `'HOST' | 'PLAYER' | 'SPECTATOR'`)
- `joined_at` (timestamptz, default now)
- **PK composta:** `(campaign_id, user_id)`

## 5. `characters`
Fichas de personagens jogáveis e companheiros (*sidekicks*).
- `id` (uuid, PK)
- `campaign_id` (uuid, FK -> `campaigns.id`, on delete cascade)
- `controlled_by_user_id` (uuid, FK -> `users.id`, nullable — `NULL` indica controle da IA/Sidekick)
- `ruleset_id` (text, not null)
- `name` (text, not null)
- `is_sidekick` (boolean, not null, default false)
- `level` (integer, not null, default 1)
- `sheet_data` (jsonb, not null — atributos, HP, CA, perícias, inventário, magias e condições validados pelo ruleset)
- `created_at` / `updated_at` (timestamptz)

## 6. `sessions`
Agrupamento episódico de jogadas para retomada ("Anteriormente em...") e checkpoints.
- `id` (uuid, PK)
- `campaign_id` (uuid, FK -> `campaigns.id`, on delete cascade)
- `session_number` (integer, not null)
- `status` (text, not null — `'OPEN' | 'CLOSED'`)
- `recap_summary` (text, nullable — gerado de forma assíncrona ao encerrar)
- `started_at` (timestamptz, default now)
- `ended_at` (timestamptz, nullable)
- **Índice único:** `(campaign_id, session_number)`

## 7. `campaign_events` (Append-Only)
Log imutável de toda ação, rolagem, mudança de estado e narração.
- `id` (uuid, PK)
- `campaign_id` (uuid, FK -> `campaigns.id`, on delete cascade)
- `session_id` (uuid, FK -> `sessions.id`, not null)
- `seq` (integer, not null — sequencial estrito por campanha)
- `actor_type` (text, not null — `'PLAYER' | 'CHARACTER' | 'AI_GM' | 'SYSTEM'`)
- `actor_id` (uuid, nullable)
- `event_type` (text, not null — ex.: `'PLAYER_INTENT'`, `'ROLL_REQUESTED'`, `'DICE_ROLLED'`, `'STATE_MUTATED'`, `'GM_NARRATION'`)
- `payload` (jsonb, not null)
- `created_at` (timestamptz, default now)
- **Índice único:** `(campaign_id, seq)`

## 8. `active_encounters`
Estado vivo do combate em andamento (no máximo 1 ativo por campanha).
- `id` (uuid, PK)
- `campaign_id` (uuid, FK -> `campaigns.id`, unique, on delete cascade)
- `map_id` (uuid, FK -> `maps.id`, on delete set null, nullable — mapa de zona ou battlemap tático associado ao encontro)
- `round` (integer, not null, default 1)
- `active_turn_index` (integer, not null, default 0)
- `initiative_order` (jsonb, not null — lista ordenada de combatentes, HP de inimigos, condições, ações restantes no turno e posição espacial opcional `position?: { zone_id?: string, x?: number, y?: number }`)
- `environment_tags` (jsonb, not null, default `'[]'`)
- `updated_at` (timestamptz, default now)

## 9. `world_entities` (Lorebook, Registro de Feitos & Memória Vetorial)
Fonte de verdade narrativa e causal para impedir alucinação da IA e garantir que escolhas passadas do jogador gerem consequências reais na história.
- `id` (uuid, PK)
- `campaign_id` (uuid, FK -> `campaigns.id`, on delete cascade)
- `entity_type` (text, not null — `'NPC' | 'LOCATION' | 'FACTION' | 'QUEST' | 'ITEM' | 'DEED' | 'MEMORY'`)
- `name` (text, not null — ex.: nome do NPC/local ou título curto do feito, como `"Poupou o Capitão Vane"`)
- `status` (text, not null, default `'ACTIVE'` — ex.: `'ALIVE'`, `'DEAD'`, `'COMPLETED'`, ou para `DEED`: `'DORMANT' | 'TRIGGERED' | 'RESOLVED'`)
- `summary` (text, not null)
- `metadata` (jsonb, not null, default `'{}'` — lealdade, última localização, segredos; para `DEED`: `{ source_seq, session_number, impact_weight: 'MINOR' | 'MAJOR' | 'PIVOTAL', related_entity_ids: uuid[], faction_reputation_delta?: Record<string, number>, dormant_hook?: string }`)
- `embedding` (vector(768), nullable — ajustável conforme modelo de embedding escolhido no M3)
- `updated_at` (timestamptz, default now)
- **Índices:** `(campaign_id, entity_type, status)` + índice GIN em `metadata` (lookup causal rápido por `related_entity_ids`) + índice HNSW em `embedding` (no M3).

## 10. `maps` (Sistema Unificado de Mapas)
Representa os três níveis espaciais na mesma estrutura hierárquica: Exploração (Mundo/Região), Zonas conectadas e Battlemap em Grid 2D Tático.
- `id` (uuid, PK)
- `campaign_id` (uuid, FK -> `campaigns.id`, on delete cascade, not null)
- `parent_map_id` (uuid, FK -> `maps.id`, on delete set null, nullable — permite hierarquia Mundo -> Região -> Masmorra/Combate)
- `name` (text, not null)
- `map_type` (text, not null — `'WORLD' | 'REGION' | 'ZONE' | 'TACTICAL_GRID'`)
- `image_url` (text, nullable)
- `config` (jsonb, not null, default `'{}'` — estrutura flexível conforme o tipo: dimensões/escala do grid, nós e conexões de exploração, ou zonas com tags de cena vinculadas)
- `fog_of_war` (jsonb, not null, default `'{}'` — áreas/nós revelados ou máscara de células visíveis)
- `created_at` / `updated_at` (timestamptz, default now)
- **Índice:** `(campaign_id, map_type)`

## 11. `compendium_entries` (Compêndio SRD & Importação Privada de Livros)
Catálogo estruturado de regras, bestiário, magias, itens, classes e espécies — unificando conteúdo oficial (ex.: SRD 5.2) e entradas privadas importadas de PDFs/homebrew por usuário.
- `id` (uuid, PK)
- `ruleset_id` (text, not null — ex.: `'dnd-2024'`)
- `owner_id` (uuid, FK -> `users.id`, on delete cascade, nullable — `NULL` indica entrada oficial/pública do sistema; preenchido indica conteúdo privado do usuário)
- `source_name` (text, not null — ex.: `'SRD 5.2'` ou título do livro/PDF importado)
- `entry_type` (text, not null — `'CLASS' | 'SPECIES' | 'BACKGROUND' | 'FEAT' | 'SPELL' | 'MONSTER' | 'ITEM' | 'RULE'`)
- `slug` (text, not null)
- `name` (text, not null)
- `summary` (text, nullable)
- `data` (jsonb, not null — dados mecânicos estruturados e validados via Zod pelo respectivo `ruleset`)
- `embedding` (vector(768), nullable — busca semântica pelo Mestre IA e pela UI no M3)
- `is_official` (boolean, not null, default false)
- `created_at` / `updated_at` (timestamptz, default now)
- **Índices:** `(ruleset_id, entry_type)`, `(owner_id, ruleset_id)`, índice único por escopo (`(ruleset_id, entry_type, slug)` onde `owner_id IS NULL` e `(owner_id, ruleset_id, entry_type, slug)` onde `owner_id IS NOT NULL`), + índice HNSW em `embedding` (no M3).