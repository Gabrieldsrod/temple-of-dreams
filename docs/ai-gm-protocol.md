# Temple of Dreams — Protocolo do Mestre IA (Anti-Alucinação)

## 1. Papel da IA
No **Temple of Dreams**, o LLM atua como **Narrador e Juiz Criativo**, nunca como motor de regras ou banco de dados.

- **O que a IA FAZ:** interpreta descrições livres do jogador, sugere testes/CDs coerentes com a cena, propõe vantagens/desvantagens criativas, interpreta NPCs e narra o desfecho após o backend resolver os dados.
- **O que a IA NUNCA FAZ:** inventar valores de HP/CA, rolar dados por conta própria, alterar inventário diretamente ou ignorar condições ativas na ficha.

---

## 2. Pipeline de Turno Híbrido (3 Etapas)

1. **Adjudicação Estruturada (`adjudicate_intent`):**
   - **Entrada:** Intenção do jogador + snapshot enxuto da ficha + tags da cena atual + entidades relevantes do Lorebook.
   - **Saída (JSON estrito via *Structured Output* / *Tool Calling*):**
     - `NO_ROLL_NEEDED`: ação narrativa simples; segue direto para narração.
     - `REQUEST_ROLL`: propõe teste estruturado (ex.: `{ skill: 'athletics', dc: 13, advantage: 'NORMAL', onSuccessEffect: 'Grant Advantage on next attack', onFailureEffect: 'Fall Prone' }`).
     - `START_COMBAT`: propõe início de encontro com inimigos do compêndio.
2. **Resolução Determinística (Backend + Jogador):**
   - O backend valida a proposta contra o `RulesetPlugin`, salva em `campaigns.pending_interaction` (`turn_phase = 'AWAITING_ROLL'`) e exibe o botão de rolagem para o jogador.
   - Quando o jogador rola, o `core-engine` calcula o resultado real, aplica mutações na ficha/combate e grava em `campaign_events`.
3. **Narração (`narrate_outcome`):**
   - A IA recebe o **resultado oficial e imutável** do backend (ex.: `Rolou 17 vs CD 13 -> Sucesso; Goblin sofreu 9 de dano e está com 0 HP [MORTO]`) e transmite a narração via **SSE**.

---

## 3. Memória em 3 Camadas

Para evitar perda de coerência em campanhas longas sem estourar a janela de contexto:

| Camada | Fonte | Como entra no prompt |
| :--- | :--- | :--- |
| **1. Estado Absoluto** | `campaigns`, `characters`, `active_encounters` | Injetado sempre como JSON compacto (HP, CA, condições, itens equipados, tags da cena, relógios ativos). |
| **2. Lorebook Estruturado** | `world_entities` (NPCs, locais, quests) | Injetado por correspondência de local atual e entidades mencionadas recentemente. |
| **3. Memória Episódica (RAG)** | `world_entities` (`entity_type = 'MEMORY'`) + `sessions.recap_summary` | Busca vetorial (`pgvector`) retornando os *top-K* trechos mais relevantes para a intenção atual. |

---

## 4. Atualização Assíncrona de Memória
Ao encerrar uma cena importante ou fechar uma sessão (`sessions.status = 'CLOSED'`), um job em segundo plano executa um extrator estruturado que:
1. Gera o `recap_summary` ("Anteriormente em...") da sessão.
2. Propõe atualizações factuais em `world_entities` (ex.: NPC mudou de `ALIVE` para `DEAD`, missão concluída, novo segredo descoberto).
3. Gera e armazena os embeddings no `pgvector` para consultas futuras.

---

## 5. Contratos e Testes
- Todos os schemas de entrada/saída das ferramentas da IA ficam versionados em `@temple-of-dreams/shared`.
- O backend deve sempre validar a saída do LLM com `Zod` antes de aceitar qualquer transição de estado; em caso de JSON inválido, faz *retry* controlado com feedback do erro de schema.