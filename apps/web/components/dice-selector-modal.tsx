"use client";

import { useEffect, useState } from "react";
import { Dices, Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DiceSelectorModalProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onRoll: (formula: string) => void;
}

const DIE_TYPES = [
  { sides: 4, label: "d4", hint: "Tetraedro" },
  { sides: 6, label: "d6", hint: "Cubo" },
  { sides: 8, label: "d8", hint: "Octaedro" },
  { sides: 10, label: "d10", hint: "Decaedro" },
  { sides: 12, label: "d12", hint: "Dodecaedro" },
  { sides: 20, label: "d20", hint: "Icosaedro" },
  { sides: 100, label: "d100", hint: "Percentil" },
] as const;

type KeepMode = "normal" | "kh" | "kl";

const FORMULA_PATTERN = /^(\d*)d(\d+)(?:(kh|kl)(\d+))?([+-]\d+)?$/i;

function buildFormula(
  count: number,
  sides: number,
  keepMode: KeepMode,
  modifier: number,
): string {
  const effectiveCount = keepMode !== "normal" && count < 2 ? 2 : count;
  const keepPart = keepMode === "normal" ? "" : `${keepMode}1`;
  const modPart =
    modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : "";
  return `${effectiveCount}d${sides}${keepPart}${modPart}`;
}

export function isValidDiceFormula(raw: string): boolean {
  const normalized = raw.replace(/\s+/g, "");
  const match = FORMULA_PATTERN.exec(normalized);
  if (!match) return false;
  const count = match[1] ? Number.parseInt(match[1], 10) : 1;
  const sides = Number.parseInt(match[2] ?? "0", 10);
  const keepCount = match[4] ? Number.parseInt(match[4], 10) : undefined;
  if (count < 1 || count > 100) return false;
  if (sides < 2 || sides > 1000) return false;
  if (keepCount !== undefined && (keepCount < 1 || keepCount > count)) {
    return false;
  }
  return true;
}

export function DiceSelectorModal({
  open,
  busy,
  onClose,
  onRoll,
}: DiceSelectorModalProps) {
  const [sides, setSides] = useState<number>(20);
  const [count, setCount] = useState<number>(1);
  const [keepMode, setKeepMode] = useState<KeepMode>("normal");
  const [modifier, setModifier] = useState<number>(0);
  const [customFormula, setCustomFormula] = useState<string>("1d20");

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function syncBuilder(
    nextCount: number,
    nextSides: number,
    nextKeep: KeepMode,
    nextMod: number,
  ) {
    setCount(nextCount);
    setSides(nextSides);
    setKeepMode(nextKeep);
    setModifier(nextMod);
    setCustomFormula(buildFormula(nextCount, nextSides, nextKeep, nextMod));
  }

  const trimmedFormula = customFormula.replace(/\s+/g, "");
  const formulaValid = isValidDiceFormula(trimmedFormula);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formulaValid || busy) return;
    onClose();
    onRoll(trimmedFormula);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Seletor de Dados 3D"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface-container border border-outline-variant rounded-[4px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Dices className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="font-headline text-base tracking-[0.4px] text-on-surface">
              Escolher Dados
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
            aria-label="Fechar seletor de dados"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-5">
          {/* Escolha do Poliedro */}
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
              Tipo de Dado
            </span>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {DIE_TYPES.map((die) => {
                const active = sides === die.sides;
                return (
                  <button
                    key={die.sides}
                    type="button"
                    onClick={() =>
                      syncBuilder(count, die.sides, keepMode, modifier)
                    }
                    title={die.hint}
                    className={`py-2 px-1 rounded-[2px] border font-mono text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                      active
                        ? "bg-primary-container border-primary text-on-primary-container"
                        : "bg-surface border-outline-variant text-on-surface hover:border-primary/60"
                    }`}
                  >
                    {die.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantidade + Modificador */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                Quantidade
              </span>
              <div className="flex items-center border border-outline-variant bg-surface rounded-[2px]">
                <button
                  type="button"
                  onClick={() =>
                    syncBuilder(
                      Math.max(1, count - 1),
                      sides,
                      keepMode,
                      modifier,
                    )
                  }
                  className="h-9 w-9 flex items-center justify-center text-on-surface-variant hover:text-on-surface border-r border-outline-variant cursor-pointer"
                  aria-label="Diminuir quantidade"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="flex-1 text-center font-mono text-sm font-semibold text-on-surface tabular-nums">
                  {count}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    syncBuilder(
                      Math.min(10, count + 1),
                      sides,
                      keepMode,
                      modifier,
                    )
                  }
                  className="h-9 w-9 flex items-center justify-center text-on-surface-variant hover:text-on-surface border-l border-outline-variant cursor-pointer"
                  aria-label="Aumentar quantidade"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                Modificador
              </span>
              <div className="flex items-center border border-outline-variant bg-surface rounded-[2px]">
                <button
                  type="button"
                  onClick={() =>
                    syncBuilder(
                      count,
                      sides,
                      keepMode,
                      Math.max(-20, modifier - 1),
                    )
                  }
                  className="h-9 w-9 flex items-center justify-center text-on-surface-variant hover:text-on-surface border-r border-outline-variant cursor-pointer"
                  aria-label="Diminuir modificador"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="flex-1 text-center font-mono text-sm font-semibold text-on-surface tabular-nums">
                  {modifier >= 0 ? `+${modifier}` : modifier}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    syncBuilder(
                      count,
                      sides,
                      keepMode,
                      Math.min(30, modifier + 1),
                    )
                  }
                  className="h-9 w-9 flex items-center justify-center text-on-surface-variant hover:text-on-surface border-l border-outline-variant cursor-pointer"
                  aria-label="Aumentar modificador"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Modo de Rolagem */}
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
              Modo de Rolagem
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "normal", label: "Normal" },
                  { id: "kh", label: "Vantagem" },
                  { id: "kl", label: "Desvantagem" },
                ] as const
              ).map((mode) => {
                const active = keepMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      const nextCount =
                        mode.id !== "normal" && count < 2
                          ? 2
                          : mode.id === "normal" && keepMode !== "normal" && count === 2
                            ? 1
                            : count;
                      syncBuilder(nextCount, sides, mode.id, modifier);
                    }}
                    className={`py-1.5 px-2 rounded-[2px] border text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? "bg-secondary-container border-secondary text-on-secondary-container"
                        : "bg-surface border-outline-variant text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fórmula Livre */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="dice-formula-input"
                className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant"
              >
                Fórmula personalizada
              </label>
              <span className="font-mono text-[10px] text-on-surface-variant">
                Atalho no chat: /r {trimmedFormula || "1d20"}
              </span>
            </div>
            <input
              id="dice-formula-input"
              type="text"
              value={customFormula}
              onChange={(e) => setCustomFormula(e.target.value)}
              placeholder="Ex.: 2d6+3, 4d6kh3, 1d20+5"
              className={`h-10 px-3 rounded-[2px] bg-surface border font-mono text-sm text-on-surface focus:outline-none ${
                formulaValid
                  ? "border-outline-variant focus:border-primary"
                  : "border-error text-on-error-container"
              }`}
            />
            {!formulaValid && (
              <span className="text-[11px] text-error">
                Formato inválido. Exemplos: 1d20+5, 2d20kh1+3, 4d6kh3, 3d8.
              </span>
            )}
          </div>

          {/* Rodapé de Ação */}
          <div className="pt-2 border-t border-outline-variant flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!formulaValid || busy}>
              <Dices className="h-4 w-4" aria-hidden="true" />
              <span>Rolar {formulaValid ? trimmedFormula : "Dados"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
