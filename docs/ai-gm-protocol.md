# Temple of Dreams — Contrato Multi-Sistema (`RulesetPlugin`)

## 1. Objetivo
Permitir que o **Temple of Dreams** suporte múltiplos sistemas de RPG (iniciando com **D&D 2024 / SRD 5.2** e podendo adicionar *Call of Cthulhu*, *Pathfinder*, *Ordem Paranormal*, etc.) sem alterar o núcleo (`@temple-of-dreams/core-engine`) nem o banco de dados.

---

## 2. Responsabilidades

| Pacote | O que faz | O que NÃO faz |
| :--- | :--- | :--- |
| `@temple-of-dreams/core-engine` | Parser de dados (`1d20kh1+5`), máquina de estados de turno, registro de plugins e tipos base de eventos. | Não conhece CA, atributos de D&D, magias ou perícias específicas. |
| `@temple-of-dreams/ruleset-dnd2024` | Implementa `RulesetPlugin` para D&D 2024: schema Zod da ficha, cálculos derivados, resolução de testes/ataques e compêndio SRD 5.2. | Não acessa banco de dados, HTTP ou SDKs de IA. |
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
---

## 3. Interface Base (`RulesetPlugin`)

Todo cartucho de sistema deve exportar um objeto que implemente o contrato abaixo (definido em `packages/core-engine`):

```ts
import { z } from 'zod';

export interface DiceRollResult {
  formula: string;
  rolls: number[];
  kept: number[];
  modifier: number;
  total: number;
  isCriticalSuccess?: boolean;
  isCriticalFailure?: boolean;
}

export interface ActionResolution {
  success: boolean;
  summary: string;
  mutations: StateMutation[]; // Alterações determinísticas a aplicar na ficha/combate
}

export interface RulesetPlugin<TSheet = unknown> {
  readonly id: string;            // ex.: 'dnd-2024'
  readonly name: string;          // ex.: 'D&D 5e (2024 / SRD 5.2)'
  readonly version: string;       // ex.: '1.0.0'

  // Validação e derivação de ficha
  readonly sheetSchema: z.ZodType<TSheet>;
  computeDerivedStats(sheet: TSheet): TSheet;
  validateCharacterCreation(sheet: TSheet, mode: 'GUIDED' | 'HOMEBREW'): {
    valid: boolean;
    errors: string[];
  };

  // Resolução mecânica
  resolveSkillCheck(params: {
    sheet: TSheet;
    skillId: string;
    dc: number;
    roll: DiceRollResult;
    advantageState?: 'NORMAL' | 'ADVANTAGE' | 'DISADVANTAGE';
  }): ActionResolution;

  resolveAttack(params: {
    attacker: TSheet;
    targetAc: number;
    attackRoll: DiceRollResult;
    damageRoll?: DiceRollResult;
    weaponId?: string;
  }): ActionResolution;

  applyDamage(sheet: TSheet, amount: number, damageType: string): {
    updatedSheet: TSheet;
    triggeredConditions: string[]; // ex.: 'UNCONSCIOUS'
  };

  // Metadados para UI e Mestre IA
  getSkillsList(): Array<{ id: string; name: string; ability: string }>;
  getConditionsList(): Array<{ id: string; name: string; description: string }>;
}
```

---

## 4. Escopo Inicial do `ruleset-dnd2024` (M1)
Para manter o MVP enxuto e jogável:
- **Atributos e Modificadores:** FOR, DES, CON, INT, SAB, CAR + Bônus de Proficiência por nível.
- **Criação de Ficha (Níveis 1–3):** Modos `GUIDED` (regras SRD 5.2) e `HOMEBREW` (livre).
- **Combate Base:** Iniciativa, CA (sem armadura, leve, média, pesada + escudo), ataques corpo a corpo/distância, vantagem/desvantagem, acerto crítico (dobra dados de dano), condições básicas (`PRONE`, `POISONED`, `RESTRAINED`, `UNCONSCIOUS`) e testes contra morte.
- **Descansos:** Descanso Curto (Dados de Vida) e Descanso Longo (recuperação de HP e espaços de magia).