# Temple of Dreams — Contrato Multi-Sistema (`RulesetPlugin`)

## 1. Objetivo
Permitir que o **Temple of Dreams** suporte múltiplos sistemas de RPG (iniciando com **D&D 2024 / SRD 5.2** e podendo adicionar *Call of Cthulhu*, *Pathfinder*, *Ordem Paranormal*, etc.) sem alterar o núcleo (`@temple-of-dreams/core-engine`) nem o banco de dados.

---

## 2. Responsabilidades

| Pacote | O que faz | O que NÃO faz |
| :--- | :--- | :--- |
| `@temple-of-dreams/core-engine` | Parser de dados (`1d20kh1+5`), máquina de estados de turno, registro de plugins e tipos base de eventos. | Não conhece CA, atributos de D&D, magias ou perícias específicas. |
| `@temple-of-dreams/ruleset-dnd2024` | Implementa `RulesetPlugin` para D&D 2024: schema Zod da ficha, cálculos derivados, resolução de testes/ataques e compêndio SRD 5.2. | Não acessa banco de dados, HTTP ou SDKs de IA. |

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

## 4. Escopo do `core-engine` e `ruleset-dnd2024` (M1 -> M4)
Para manter o núcleo determinístico 100% testado antes de ligar na UI ou na IA:
- **`core-engine` (M1):**
  - Parser e rolador de dados (`1d20`, `2d20kh1`, `2d20kl1`, `4d6kh3`, críticos/falhas críticas e modificadores).
  - Contrato `RulesetPlugin` + `RulesetRegistry`.
  - Máquina de estados de turno (`FREE_PLAY`, `AWAITING_ROLL`, `COMBAT_ACTIVE`, `AI_GENERATING`), fila de iniciativa, rodadas e economia de ações.
- **`ruleset-dnd2024` (M1):**
  - **Schema Zod da Ficha:** atributos (FOR, DES, CON, INT, SAB, CAR), modificadores, proficiência, perícias, resistências, HP, CA, espaços de magia, inventário e condições.
  - **Criação de Ficha (Níveis 1–3):** modos `GUIDED` (regras SRD 5.2) e `HOMEBREW` (livre).
  - **Cálculos e Primitivas Mecânicas:** CA (sem armadura, leve, média, pesada + escudo), ataques, CD de magias, descansos curto/longo, condições básicas (`PRONE`, `POISONED`, `RESTRAINED`, `UNCONSCIOUS`), testes contra morte e primitivas (`MELEE_ATTACK`, `RANGED_ATTACK`, `SAVING_THROW`, `APPLY_CONDITION`, `STAT_MODIFIER`).
  - **Seed Enxuto do SRD 5.2:** `seed-srd-mini.json` (4 classes, 4 espécies, equipamento básico, ~20 magias e ~10 monstros nível 1–3).
- **Evolução (M3–M4):**
  - **M3:** ETL completo do SRD 5.2 gravando bestiário, magias e itens em `compendium_entries`, mais regras de combate por zonas (`ZONE`).
  - **M4:** Matemática espacial de Grid 2D no `core-engine` (alcance, cobertura, *A*\*) e implementação de um segundo cartucho (`packages/ruleset-*`, ex.: *Call of Cthulhu*, *Pathfinder* ou *Ordem Paranormal*).