# Temple of Dreams — Arquitetura do Sistema

## 1. Princípio Fundamental
O **Temple of Dreams** separa estritamente **Estado e Regras** (determinísticos, no backend) de **Narrativa e Adjudicação Criativa** (assistidas por IA). O jogo é modelado como um **multiplayer de 1 jogador**: toda ação entra como um comando validado e sai como um evento persistido.

---

## 2. Topologia do Monorepo

```text
temple-of-dreams/
├── apps/
│   ├── api/                  # NestJS (REST + SSE, Drizzle ORM, Orquestrador IA)
│   └── web/                  # Next.js (App Router, Tailwind CSS, shadcn/ui)
├── packages/
│   ├── core-engine/          # @temple-of-dreams/core-engine (agnóstico, 100% puro)
│   ├── ruleset-dnd2024/      # @temple-of-dreams/ruleset-dnd2024 (cartucho D&D 2024)
│   └── shared/               # @temple-of-dreams/shared (contratos Zod e DTOs)
└── docs/                     # Especificações técnicas e contratos
```

---

## 3. Fluxo de Ação (Command -> Event)

1. **Intenção do Jogador (`apps/web`):** O jogador envia uma ação livre (texto) ou uma ação mecânica (ex.: atacar com espada longa, usar magia, rolar teste pendente) junto com o `expected_version` da campanha.
2. **Validação e Lock (`apps/api`):** O NestJS verifica permissão em `campaign_members`, checa `campaigns.version` (*Optimistic Locking*) e valida se a ação é permitida na `turn_phase` atual.
3. **Resolução (`core-engine` + `ruleset` + `AI GM`):**
   - Se for uma ação narrativa/criativa: o Orquestrador IA avalia a intenção e retorna um JSON estruturado (ex.: pedir teste de Atletismo CD 13). O backend salva `turn_phase = 'AWAITING_ROLL'` e `pending_interaction`.
   - Se for uma rolagem/ação mecânica: o `core-engine` executa a rolagem, o `ruleset` calcula o impacto (dano, condições, gasto de recursos) e atualiza o estado.
4. **Persistência Transacional (PostgreSQL):** Em uma única transação:
   - Atualiza estado vivo (`campaigns`, `characters`, `active_encounters`).
   - Insere evento imutável em `campaign_events` com `seq = last_seq + 1`.
   - Incrementa `campaigns.version`.
5. **Streaming / Broadcast:**
   - **MVP (Solo):** A API faz streaming da narração e dos eventos de estado via **SSE (Server-Sent Events)**.
   - **Futuro (Multiplayer):** Os eventos são publicados no **Redis Pub/Sub** e distribuídos via **WebSockets** para todos os membros conectados na sala `campaign:{id}`.

---

## 4. Máquina de Estados do Turno (`turn_phase`)

| Fase | Comportamento | Recuperação após F5 |
| :--- | :--- | :--- |
| `FREE_PLAY` | Exploração livre; aceita texto narrativo ou ações fora de combate. | Carrega histórico recente, ficha e estado da cena. |
| `AWAITING_ROLL` | Aguardando rolagem específica solicitada pelo motor/IA. | Renderiza o card interativo do teste salvo em `pending_interaction`. |
| `COMBAT_ACTIVE` | Combate por turnos ativo em `active_encounters`. | Restaura ordem de iniciativa, HP de inimigos e destaca o ator da vez. |
| `AI_GENERATING` | Lock temporário enquanto o LLM processa (com timeout de segurança). | Evita comandos duplicados; libera automaticamente em caso de falha/timeout. |

---

## 5. Histórias Prontas, Adaptáveis e Originais (Blueprints)
Aventuras não são blocos estáticos de texto, mas **Blueprints estruturados** (`blueprints.structure` em JSONB) contendo:
- Premissa, tom e nível inicial recomendado.
- Locais iniciais e conexões.
- Elenco de NPCs base (motivações, segredos, status inicial).
- Ganchos de trama, gatilhos e tabelas de encontros.

**Modos de uso:**
- **Jogar pronta:** Instancia uma `campaign` referenciando o `blueprint_id` oficial.
- **Adaptar (*Fork*):** Clona o registro em `blueprints` com `parent_blueprint_id` preenchido, permitindo editar vilões, NPCs e ganchos antes ou durante a campanha.
- **Criar do zero:** Montagem guiada (manual ou assistida por IA) que gera um novo Blueprint válido.

---

## 6. Estado Espacial e Mapas (Fonte Única da Verdade)
O backend (`core-engine` + regras do sistema) é sempre a **fonte única da verdade** para posições de personagens/tokens, conexões entre nós/zonas, distâncias e alcance (em mapas de exploração, zonas ou grid 2D tático).
- A IA **nunca** calcula coordenadas, alcances ou altera posições diretamente: recebe do backend fatos espaciais já traduzidos (ex.: zona atual, inimigos em alcance corpo a corpo, tags do ambiente).
- Qualquer movimentação ou mudança de mapa proposta pela IA ocorre apenas via **Tool Calling** validado pelo backend antes de persistir em `maps`, `campaigns.scene_state` e `active_encounters`.