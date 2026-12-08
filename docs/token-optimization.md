# Temple of Dreams — Plano de Consumo Otimizado de Tokens (LLM & RAG)

## 1. Objetivo: Máxima Qualidade Narrativa por Token
Garantir que uma **campanha solo completa (300 a 500+ turnos)** entregue **prosa literária imersiva, NPCs com voz própria e continuidade digna de um ótimo Mestre humano**, ao mesmo tempo em que mantém baixa latência no streaming SSE e **redução de 80% a 90% no custo de tokens** em relação a abordagens tradicionais por chat acumulativo.

> **Princípio Central:** Prompts gigantescos (20k–40k tokens) *pioram* a qualidade da IA por diluição de atenção (*Lost in the Middle*), gerando clichês, repetição e esquecimento de detalhes da cena. O objetivo não é "cortar contexto às cegas", e sim **eliminar 100% do ruído mecânico/redundante para concentrar a janela de atenção em sinais dramáticos de alta densidade**.

---

## 2. Os 7 Pilares de Otimização

### 2.1. Fast-Path Determinístico (Zero-LLM na Etapa 1)
Nem toda ação do jogador precisa passar pelas duas chamadas do pipeline (`adjudicate_intent` + `narrate_outcome`):
- **Ações mecânicas estruturadas pela UI** (ex.: atacar alvo selecionado com arma equipada, rolar um `pending_interaction`, conjurar magia catalogada, beber poção, mover entre nós/zonas adjacentes, descansar): **pulam `adjudicate_intent` (0 tokens)**, resolvem direto no `core-engine` + `ruleset` e fazem **apenas 1 chamada** (`narrate_outcome`).
- **Micro-ações de gestão** (equipar/desequipar item fora de combate, organizar inventário, comprar item de tabela fixa): **0 chamadas de LLM** — geram apenas log determinístico em `campaign_events`.
- **Texto livre sem rolagem (`NO_ROLL_NEEDED`):** em interações triviais fora de combate, permitir resposta unificada sem segunda rodada quando nenhuma mutação mecânica for necessária.

### 2.2. Ordenação de Prompt para *Prompt Caching*
O *Context Builder* monta as mensagens sempre na ordem **mais estático → mais dinâmico**, maximizando *cache hits* de prefixo (75%–90% de desconto nos tokens de entrada cacheados nos provedores modernos):
1. **[Prefixo Estático Global]:** System Prompt do Mestre IA + diretrizes de estilo + schemas das *Tools* (sem timestamps ou IDs variáveis no topo).
2. **[Estático de Campanha/Sessão]:** Premissa do Blueprint + **Recap em 2 Níveis** (crônica consolidada por arco das sessões `1..N-2` + recap *detalhado* da sessão imediatamente anterior `N-1` com pistas e o *cliffhanger* exato onde parou) + **feitos `PIVOTAL` da campanha** + identidade fixa do personagem.
3. **[Semi-Estático de Cena]:** **Escudo do Mestre do capítulo/nó atual** (bastidores do `blueprint.structure`: segredos, pistas da sala, motivações ocultas e caminhos possíveis) + local/zona atual, conexões espaciais, NPCs/quests ativos e **feitos passados `DORMANT` vinculados por `related_entity_ids`**.
4. **[Dinâmico do Turno — sempre no final]:** Snapshot enxuto do estado vivo (HP, CA, recursos gastos, condições), janela recente adaptativa (2 turnos *verbatim* em combate; 6–8 turnos *verbatim* em diálogo/investigação/retomada) e intenção/resultado atual.

### 2.3. Orçamento Elástico de Contexto (*Context Budget* Adaptativo)
Nunca injetar o histórico bruto de `campaign_events` nem o JSONB completo da ficha (`sheet_data`). Em vez de um teto único que empobreceria diálogos longos, o orçamento se adapta à fase da cena — mantendo **~2.200–2.800 tokens em combate** e **~4.500–5.500 tokens em diálogo, investigação ou retomada de sessão** (com ~65%+ no prefixo cacheado):

| Bloco do Prompt | Orçamento Alvo | Estratégia de Compressão & Profundidade |
| :--- | :--- | :--- |
| **System + Tools + Few-Shots** | 600–900 tokens | Regras de estilo, *Golden Few-Shots* e schemas objetivos; 100% cacheável no prefixo. |
| **Recap em 2 Níveis + Feitos `PIVOTAL`** | 500–900 tokens | Sessão anterior (`N-1`) detalhada (~400 tokens, com *cliffhanger* e promessas) + sessões antigas (`1..N-2`) consolidadas por arco (~400 tokens); cacheado por sessão. |
| **Escudo do Mestre (Cena do Blueprint)** | 400–600 tokens | Segredos, pistas disponíveis, plano do vilão e gatilhos do nó atual (`active_plot_nodes`); cacheado enquanto permanecer na cena. |
| **Snapshot de Ficha/Combate** | 200–350 tokens | Serialização compacta: atributos/modificadores, `HP`, `CA`, condições ativas, itens equipados e recursos disponíveis. |
| **Fatos Espaciais / Cena** | 150–250 tokens | Zona/posição atual, âncoras sensoriais, tags ativas, relógios e alvos/alcances calculados pelo `core-engine`. |
| **Lorebook, Feitos (`DEED`) + RAG** | 400–600 tokens | Entidades da cena (`voice_style`, motivação) + **feitos `DORMANT` ligados por grafo causal SQL (`related_entity_ids`)** + Top-3 memórias/compêndio via `pgvector`. |
| **Histórico Recente Adaptativo** | 450–1.500 tokens | **Combate:** últimos 2 turnos *verbatim* + 4 compactados. **Diálogo / Investigação / Retomada:** últimos **6 a 8 turnos *verbatim*** para preservar subtexto, pistas e continuidade. |

> **Busca Ativa sob Demanda (`lookup_history`):** se o jogador mencionar um detalhe obscuro de sessões antigas fora do pacote inicial, a própria IA pode acionar a ferramenta `lookup_history(query)` (M3) para consultar `world_entities`, `campaign_events` ou `compendium_entries` antes de narrar.

### 2.4. Roteamento de Modelos Orientado a Impacto Dramático (*Quality-First Tiering*)
Economizar nos bastidores mecânicos para investir modelo forte onde o jogador realmente lê e sente:
- **Tier 1 — Rápido & Econômico (classe *Flash / Mini / Haiku*):**
  - `adjudicate_intent` (classificação e *Tool Calling* estruturado — tarefa lógica onde velocidade importa mais que floreio).
  - Workers assíncronos BullMQ (`recap_summary` e extração de `world_entities`).
- **Tier 2 — Narrativo Padrão de Alta Fluidez:**
  - `narrate_outcome` em exploração cotidiana e trocas normais de combate.
- **Tier 3 — Escalonamento Automático para Modelo *Frontier* (classe *Pro / Sonnet*) por Gatilho Dramático:**
  O backend promove automaticamente a chamada de `narrate_outcome` para o modelo topo de linha (custo zero de detecção!) sempre que ocorrer:
  - **Crítico (`nat 20`) ou Falha Crítica (`nat 1`)**;
  - **Queda a `0 HP`**, teste contra a morte ou derrota de inimigo nomeado/chefe;
  - **Diálogo relevante com NPC nomeado** do Blueprint ou revelação de segredo;
  - **Virada de nó da trama (`active_plot_nodes`)**, chegada a um novo local importante ou abertura/fechamento de sessão;
  - Geração de plantas de mapas de zonas (M3) e estruturação de PDFs (M4).
- **Embeddings:** gerar embeddings apenas na escrita de novas memórias/entradas e em intenções livres que exijam busca semântica (pular geração de embedding em cliques mecânicos de combate).

### 2.5. Tetos de Saída (*Output Token Caps*)
Tokens de saída custam de 3x a 5x mais que tokens de entrada e determinam a latência percebida:
- **`adjudicate_intent`:** `temperature: 0.1`, `maxOutputTokens: 150`. Sem cadeia de pensamento prolixa no JSON (campo `reasoning` limitado a 1 frase curta ou omitido em produção).
- **`narrate_outcome` com teto adaptativo ao evento:**
  - **Golpe/turno comum de combate:** 2 a 4 frases (`maxOutputTokens: 180`) — mantém o combate ágil.
  - **Exploração e diálogo padrão:** 1 a 2 parágrafos (`maxOutputTokens: 350`).
  - **Transição de cena importante / clímax:** até 3 parágrafos (`maxOutputTokens: 600`).

### 2.6. Compressão Incremental & Cache em Redis
- **Sumarização por gatilho (não por turno):** o worker BullMQ só roda ao fechar sessão, trocar de região/masmorra ou a cada **12–15 turnos** acumulados.
- **Cache de Cena no Redis:** manter em cache (TTL da sessão/encontro) o bloco semi-estático da cena atual e entradas do `compendium_entries` dos monstros/magias presentes no encontro ativo, evitando buscas vetoriais repetidas a cada rodada.

### 2.7. Telemetria, Guardrails e *Graceful Degradation*
- **Auditoria por Evento:** registrar no `payload.usage` dos eventos da IA `{ model, input_tokens, cached_input_tokens, output_tokens, latency_ms }`.
- **Anti-Loop & Anti-Duplicidade:** lock `turn_phase = 'AI_GENERATING'` contra cliques duplos e máximo de **1 retry** em erro de validação Zod (enviando apenas a mensagem compacta do erro de schema).
- **Degradação Suave de Orçamento:** caso uma sessão/usuário atinja cota diária configurada, fazer *downgrade* automático do `narrate_outcome` para o **Tier 1** com teto enxuto, mantendo a campanha 100% jogável sem interrupção brusca.

---

## 3. Garantias de Qualidade Narrativa (Como Economizar sem Empobrecer a Prosa)

1. **Direção Literária e *Golden Few-Shots* no Prefixo Cacheado:**
   - Como o System Prompt é cacheado com 75%–90% de desconto, investimos ~500 tokens fixos no topo com **3 micro-exemplos de referência** (combate visceral, diálogo com subtexto e *Fail Forward*) e regras anti-clichê (proibir *"um arrepio percorre sua espinha"*, evitar terminar todo turno com *"O que você faz?"* e proibir repetir números frios como *"você tirou 17"* na prosa).
2. **Voz de NPC e Âncoras Sensoriais de Alta Densidade:**
   - Cada NPC presente injeta ~35 tokens de `voice_style` (ex.: *"fala rouca, frases curtas, desconfiado, usa gírias de marinheiro"*), motivação e atitude atual; cada local injeta 2–3 âncoras sensoriais (luz, som, cheiro). Pouquíssimos tokens, altíssimo ganho de imersão.
3. **Brief Dramático Calculado pelo Backend (*Outcome Dramatization*):**
   - Antes de chamar `narrate_outcome`, o backend traduz os números frios em descritores dramáticos sem gastar LLM:
     - **Margem do teste:** `por um triz (margem 0–1)` vs. `sólido` vs. `maestria absoluta (margem +8)` vs. `falha com complicação (Fail Forward)`.
     - **Estado físico proporcional (`HP Ratio`):** `Intacto (>75%)`, `Ferido / Bloodied (<=50%)`, `À beira do colapso (<=15%)`, `Abatido (0 HP)` — impedindo a IA de narrar um golpe "quase fatal" contra um inimigo que ainda tem 90% de vida.
4. **Registro Causal de Feitos & Consequências (`DEED`s — Efeito Borboleta com Baixo Custo de Tokens):**
   - Busca vetorial pura pode falhar quando uma escolha da Sessão 1 impacta um NPC diferente na Sessão 15 com vocabulário distinto.
   - Por isso, feitos importantes (`entity_type = 'DEED'`) guardam `related_entity_ids` (NPCs, facções, locais, nós da trama) e `dormant_hook` (`status = 'DORMANT'`). Quando qualquer entidade vinculada entra em cena, uma query SQL exata (0 tokens de busca) injeta ~40–60 tokens com o feito passado e sua consequência latente — e promove o turno ao **Tier 3 (*Frontier*)** quando essa consequência explode na história (`DORMANT -> TRIGGERED`).

---

## 4. Estimativa Comparativa (Campanha Completa de ~400 Turnos)

| Métrica | Abordagem Ingênua (Chat Acumulativo + 2 Calls Pro) | Plano Otimizado Temple of Dreams |
| :--- | :--- | :--- |
| **Chamadas LLM / 400 turnos** | ~800+ chamadas | ~520–580 chamadas (Fast-Path nas ações de UI) |
| **Input médio por chamada** | 15.000–35.000+ tokens (cresce linearmente) | ~2.400 em combate / ~4.800 em diálogo (~65%+ em *Prompt Cache*) |
| **Output médio por chamada** | 500–800 tokens | ~180–300 tokens (caps adaptativos) |
| **Volume total na campanha** | ~15M–25M+ tokens | **~1,6M–2,0M input (~1,1M+ cacheados) + ~140k output** |
| **Economia estimada de custo** | Base (100%) | **Redução de ~80% a 88% com alta profundidade narrativa** |
