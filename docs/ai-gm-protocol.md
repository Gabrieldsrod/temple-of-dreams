# Temple of Dreams — Protocolo do Mestre IA (Anti-Alucinação)

## 1. Papel da IA
No **Temple of Dreams**, o LLM atua como **Narrador e Juiz Criativo**, nunca como motor de regras ou banco de dados.

- **O que a IA FAZ:** interpreta descrições livres do jogador, sugere testes/CDs coerentes com a cena, propõe vantagens/desvantagens criativas, interpreta NPCs, gera plantas estruturadas de mapas de zonas em JSON validado (M3) e narra o desfecho após o backend resolver os dados.
- **O que a IA NUNCA FAZ:** inventar valores de HP/CA, rolar dados por conta própria, calcular coordenadas/alcances por conta própria, alterar inventário/posições diretamente ou ignorar condições ativas na ficha.

---

## 2. Pipeline de Turno Híbrido (3 Etapas)

1. **Adjudicação Estruturada (`adjudicate_intent`):**
   - **Entrada:** Intenção do jogador + snapshot enxuto da ficha + fatos espaciais traduzidos pelo backend (mapa/zona atual, alcance, tags da cena) + entidades relevantes do Lorebook + trechos relevantes de `compendium_entries`.
   - **Saída (JSON estrito via *Structured Output* / *Tool Calling* com Vercel AI SDK):**
     - `NO_ROLL_NEEDED`: ação narrativa simples; segue direto para narração.
     - **Ferramentas validadas por Zod:** `request_skill_check`, `request_attack`, `apply_scene_tag`, `move_to_zone`, `start_encounter`, `record_player_deed`, `trigger_deed_consequence`, `lookup_history` (além da geração de mapas de zonas em JSON validado no M3).
2. **Resolução Determinística (Backend + Jogador):**
   - O backend valida a proposta contra o `RulesetPlugin` (e regras espaciais do `core-engine`), salva em `campaigns.pending_interaction` (`turn_phase = 'AWAITING_ROLL'`) e exibe o botão de rolagem para o jogador.
   - Quando o jogador rola, o `core-engine` calcula o resultado real, aplica mutações na ficha/combate/mapa e grava em `campaign_events`.
3. **Narração (`narrate_outcome`):**
   - A IA recebe o **resultado oficial e imutável** do backend (ex.: `Rolou 17 vs CD 13 -> Sucesso; Goblin sofreu 9 de dano e está com 0 HP [MORTO]`) e transmite a narração em tempo real via **Vercel AI SDK + SSE**.

---

## 3. Memória em 3 Camadas

Para evitar perda de coerência em campanhas longas sem estourar a janela de contexto:

| Camada | Fonte | Como entra no prompt |
| :--- | :--- | :--- |
| **1. Estado Absoluto** | `campaigns`, `characters`, `active_encounters`, `maps` | Injetado sempre como JSON compacto (HP, CA, condições, itens equipados, fatos espaciais/zona atual, tags da cena, relógios ativos). |
| **2. Lorebook & Registro Causal de Feitos (`DEED`)** | `world_entities` (NPCs, locais, facções, quests e `DEED`s) | Injeção **determinística via SQL** (sem depender de sorte na busca vetorial): traz entidades da cena atual + todos os feitos `PIVOTAL` da campanha + feitos `DORMANT` cujo `related_entity_ids` cruze com o local, facção ou NPC presente na cena. |
| **3. Memória Episódica & Compêndio (RAG)** | `world_entities` (`entity_type = 'MEMORY'`), `sessions.recap_summary` e `compendium_entries` | Busca vetorial (`pgvector`) retornando os *top-K* trechos mais relevantes de memórias antigas e regras/magias/monstros do compêndio (oficiais + privados do usuário). |

---

## 4. Registro de Feitos (`DEED`) & Atualização Assíncrona de Memória (Redis + BullMQ)
Escolhas relevantes do jogador (poupar ou executar um inimigo, trair uma facção, salvar uma vila, quebrar um juramento) são registradas como entidades `entity_type = 'DEED'` em `world_entities` — imediatamente via *Tool Calling* (`record_player_deed`) em decisões críticas ou via worker assíncrono (**Redis + BullMQ**) ao encerrar cenas/sessões:
1. Gera o `recap_summary` ("Anteriormente em...") da sessão.
2. Cria ou atualiza `DEED`s com peso (`MINOR` | `MAJOR` | `PIVOTAL`), vínculos causais (`related_entity_ids`), variação de reputação com facções/NPCs e um gancho latente (`dormant_hook`, status `'DORMANT'`).
3. Quando uma consequência latente entra em cena e cobra seu preço (ou recompensa), o Mestre IA aciona `trigger_deed_consequence`, evoluindo o status de `'DORMANT'` para `'TRIGGERED'` / `'RESOLVED'` (evitando repetição do mesmo *payoff*).
4. Propõe atualizações factuais em `world_entities` (ex.: NPC mudou de `ALIVE` para `DEAD`, missão concluída) e gera os embeddings no `pgvector`.

---

## 5. Contratos, Roteamento de Modelos, OOC e Testes
- Todos os schemas de entrada/saída das ferramentas da IA ficam versionados em `@temple-of-dreams/shared`.
- O backend deve sempre validar a saída do LLM com `Zod` antes de aceitar qualquer transição de estado; em caso de JSON inválido, faz *retry* controlado com feedback do erro de schema.
- **Roteamento de Modelos e Custo (M3):** utilizar modelo rápido/econômico para `adjudicate_intent` e extração assíncrona de Lorebook, reservando o modelo mais capaz/criativo para `narrate_outcome`. Ver especificação completa de orçamento de contexto, *Prompt Caching*, *Fast-Path* sem LLM e tetos de saída em [docs/token-optimization.md](token-optimization.md).
- **Canal OOC (*Out-of-Character*) e Pacing:** suportar mensagens OOC (que ajustam intenção ou esclarecem regras sem gerar evento narrativo definitivo) e injetar `world_clock` + `active_plot_nodes` no contexto para manter o ritmo da campanha até sua conclusão.