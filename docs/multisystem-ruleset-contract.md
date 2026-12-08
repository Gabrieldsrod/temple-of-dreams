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

## 4. Escopo Inicial do `ruleset-dnd2024` (M1)
Para manter o MVP enxuto e jogável:
- **Atributos e Modificadores:** FOR, DES, CON, INT, SAB, CAR + Bônus de Proficiência por nível.
- **Criação de Ficha (Níveis 1–3):** Modos `GUIDED` (regras SRD 5.2) e `HOMEBREW` (livre).
- **Combate Base:** Iniciativa, CA (sem armadura, leve, média, pesada + escudo), ataques corpo a corpo/distância, vantagem/desvantagem, acerto crítico (dobra dados de dano), condições básicas (`PRONE`, `POISONED`, `RESTRAINED`, `UNCONSCIOUS`) e testes contra morte.
- **Descansos:** Descanso Curto (Dados de Vida) e Descanso Longo (recuperação de HP e espaços de magia).