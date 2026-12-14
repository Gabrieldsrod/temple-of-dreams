"use client";

import { Suspense, use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Shield, Sparkles } from "lucide-react";
import { createCharacter } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ClassPreset {
  id: string;
  label: string;
  hitDie: "d6" | "d8" | "d10" | "d12";
  baseHp: number;
  proficientSaves: string[];
  proficientSkills: string[];
  spellcastingAbility: "int" | "wis" | null;
  spellSlots: Record<string, { current: number; max: number }>;
  armor: { type: "UNARMORED" | "LIGHT" | "MEDIUM" | "HEAVY"; baseAc: number; hasShield: boolean };
  inventory: Array<Record<string, unknown>>;
}

const CLASS_PRESETS: ClassPreset[] = [
  {
    id: "Fighter",
    label: "Guerreiro (Fighter)",
    hitDie: "d10",
    baseHp: 12,
    proficientSaves: ["str", "con"],
    proficientSkills: ["athletics", "perception"],
    spellcastingAbility: null,
    spellSlots: {},
    armor: { type: "MEDIUM", baseAc: 14, hasShield: true },
    inventory: [
      {
        id: "longsword",
        name: "Espada Longa",
        category: "WEAPON",
        quantity: 1,
        equipped: true,
        weapon: { kind: "MELEE", damageFormula: "1d8", damageType: "slashing", finesse: false, mastery: "Sap" },
      },
      {
        id: "scale-mail",
        name: "Brunea (Scale Mail)",
        category: "ARMOR",
        quantity: 1,
        equipped: true,
        armor: { type: "MEDIUM", baseAc: 14 },
      },
      {
        id: "chain-mail",
        name: "Cota de Malha (Chain Mail)",
        category: "ARMOR",
        quantity: 1,
        equipped: false,
        armor: { type: "HEAVY", baseAc: 16 },
      },
      {
        id: "shield",
        name: "Escudo",
        category: "SHIELD",
        quantity: 1,
        equipped: true,
        shieldBonus: 2,
      },
    ],
  },
  {
    id: "Rogue",
    label: "Ladino (Rogue)",
    hitDie: "d8",
    baseHp: 10,
    proficientSaves: ["dex", "int"],
    proficientSkills: ["stealth", "perception", "acrobatics", "sleight_of_hand"],
    spellcastingAbility: null,
    spellSlots: {},
    armor: { type: "LIGHT", baseAc: 11, hasShield: false },
    inventory: [
      {
        id: "shortsword",
        name: "Espada Curta",
        category: "WEAPON",
        quantity: 1,
        equipped: true,
        weapon: { kind: "MELEE", damageFormula: "1d6", damageType: "piercing", finesse: true, mastery: "Vex" },
      },
      {
        id: "leather-armor",
        name: "Armadura de Couro",
        category: "ARMOR",
        quantity: 1,
        equipped: true,
        armor: { type: "LIGHT", baseAc: 11 },
      },
    ],
  },
  {
    id: "Wizard",
    label: "Mago (Wizard)",
    hitDie: "d6",
    baseHp: 8,
    proficientSaves: ["int", "wis"],
    proficientSkills: ["arcana", "investigation"],
    spellcastingAbility: "int",
    spellSlots: { "1": { current: 2, max: 2 } },
    armor: { type: "UNARMORED", baseAc: 10, hasShield: false },
    inventory: [
      {
        id: "quarterstaff",
        name: "Bordão Arcano",
        category: "WEAPON",
        quantity: 1,
        equipped: true,
        weapon: { kind: "MELEE", damageFormula: "1d6", damageType: "bludgeoning", finesse: false, mastery: "Topple" },
      },
    ],
  },
  {
    id: "Cleric",
    label: "Clérigo (Cleric)",
    hitDie: "d8",
    baseHp: 10,
    proficientSaves: ["wis", "cha"],
    proficientSkills: ["insight", "religion"],
    spellcastingAbility: "wis",
    spellSlots: { "1": { current: 2, max: 2 } },
    armor: { type: "MEDIUM", baseAc: 14, hasShield: true },
    inventory: [
      {
        id: "mace",
        name: "Maça",
        category: "WEAPON",
        quantity: 1,
        equipped: true,
        weapon: { kind: "MELEE", damageFormula: "1d6", damageType: "bludgeoning", finesse: false, mastery: "Sap" },
      },
      {
        id: "scale-mail",
        name: "Brunea (Scale Mail)",
        category: "ARMOR",
        quantity: 1,
        equipped: true,
        armor: { type: "MEDIUM", baseAc: 14 },
      },
      {
        id: "shield",
        name: "Escudo",
        category: "SHIELD",
        quantity: 1,
        equipped: true,
        shieldBonus: 2,
      },
    ],
  },
];

const SPECIES_OPTIONS = [
  { value: "Human", label: "Humano" },
  { value: "Elf", label: "Elfo" },
  { value: "Dwarf", label: "Anão" },
  { value: "Halfling", label: "Pequenino" },
] as const;

const ABILITY_OPTIONS = [
  { key: "str", label: "FOR" },
  { key: "dex", label: "DES" },
  { key: "con", label: "CON" },
  { key: "int", label: "INT" },
  { key: "wis", label: "SAB" },
  { key: "cha", label: "CAR" },
] as const;

function NewCharacterContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: campaignId } = use(params);
  const router = useRouter();

  const [mode, setMode] = useState<"GUIDED" | "HOMEBREW">("GUIDED");
  const [name, setName] = useState("Aldric");
  const [classId, setClassId] = useState<string>("Fighter");
  const [species, setSpecies] = useState<string>("Human");
  const [level, setLevel] = useState(1);
  const [abilities, setAbilities] = useState({
    str: 16,
    dex: 14,
    con: 14,
    int: 10,
    wis: 12,
    cha: 8,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedClass =
    CLASS_PRESETS.find((c) => c.id === classId) ?? CLASS_PRESETS[0]!;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await createCharacter(campaignId, {
        name: name.trim(),
        mode,
        isSidekick: false,
        sheetData: {
          className: selectedClass.id,
          species,
          level,
          speedFt: 30,
          abilities,
          hp: {
            current: selectedClass.baseHp,
            max: selectedClass.baseHp,
            temp: 0,
          },
          armor: selectedClass.armor,
          proficientSkills: selectedClass.proficientSkills,
          proficientSaves: selectedClass.proficientSaves,
          spellcastingAbility: selectedClass.spellcastingAbility,
          spellSlots: selectedClass.spellSlots,
          inventory: selectedClass.inventory,
          hitDice: {
            die: selectedClass.hitDie,
            current: level,
            max: level,
          },
          deathSaves: { successes: 0, failures: 0 },
          conditions: [],
        },
      });

      router.push(`/campaigns/${campaignId}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar o personagem. Verifique os dados da ficha.",
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="border-b border-outline-variant bg-surface-container-low">
        <div className="max-w-4xl mx-auto px-6 h-[52px] flex items-center justify-between">
          <Link
            href="/campaigns"
            className="inline-flex items-center gap-2 text-xs text-on-surface-variant hover:text-on-surface"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voltar às Campanhas</span>
          </Link>
          <Badge variant="default">CRIADOR DE FICHA • D&amp;D 2024</Badge>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10 flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant pb-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-2xl tracking-[0.4px] text-on-surface">
              Forjar Personagem
            </h1>
            <p className="font-narrative text-sm text-on-surface-variant">
              Sua Classe de Armadura, iniciativa, proficiência e CD de magia são
              calculadas automaticamente conforme as regras de D&amp;D 2024.
            </p>
          </div>

          <div className="inline-flex border border-outline-variant bg-surface-container-low p-0.5 rounded-[4px]">
            <button
              type="button"
              onClick={() => setMode("GUIDED")}
              className={`px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer transition-colors ${
                mode === "GUIDED"
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Criação Guiada
            </button>
            <button
              type="button"
              onClick={() => setMode("HOMEBREW")}
              className={`px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer transition-colors ${
                mode === "HOMEBREW"
                  ? "bg-secondary text-on-secondary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Criação Livre
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <Card>
            <CardHeader className="border-b border-outline-variant pb-3">
              <CardTitle className="text-sm">Identidade &amp; Origem</CardTitle>
            </CardHeader>
            <CardContent className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-on-surface-variant">
                  Nome do Personagem
                </span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 px-3 rounded-[2px] bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-on-surface-variant">
                  Nível {mode === "GUIDED" ? "(1 a 3)" : "(1 a 20)"}
                </span>
                <input
                  type="number"
                  min={1}
                  max={mode === "GUIDED" ? 3 : 20}
                  value={level}
                  onChange={(e) => setLevel(Number(e.target.value) || 1)}
                  className="h-9 px-3 rounded-[2px] bg-surface border border-outline-variant font-mono text-sm text-on-surface tabular-nums focus:outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-on-surface-variant">Classe</span>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="h-9 px-3 rounded-[2px] bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                >
                  {CLASS_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} — Dado {preset.hitDie}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-on-surface-variant">Espécie</span>
                <select
                  value={species}
                  onChange={(e) => setSpecies(e.target.value)}
                  className="h-9 px-3 rounded-[2px] bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                >
                  {SPECIES_OPTIONS.map((sp) => (
                    <option key={sp.value} value={sp.value}>
                      {sp.label}
                    </option>
                  ))}
                </select>
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-outline-variant pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">Atributos</CardTitle>
              <span className="font-mono text-[11px] text-on-surface-variant">
                {mode === "GUIDED" ? "Intervalo 3–20" : "Intervalo 1–30"}
              </span>
            </CardHeader>
            <CardContent className="pt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {ABILITY_OPTIONS.map(({ key, label }) => (
                <label
                  key={key}
                  className="p-3 border border-outline-variant bg-surface flex flex-col items-center gap-1.5"
                >
                  <span className="font-mono text-xs uppercase text-primary">
                    {label}
                  </span>
                  <input
                    type="number"
                    min={mode === "GUIDED" ? 3 : 1}
                    max={mode === "GUIDED" ? 20 : 30}
                    value={abilities[key]}
                    onChange={(e) =>
                      setAbilities((prev) => ({
                        ...prev,
                        [key]: Number(e.target.value) || 10,
                      }))
                    }
                    className="w-16 h-9 text-center rounded-[2px] bg-surface-container border border-outline-variant font-mono text-base font-semibold text-on-surface tabular-nums focus:outline-none focus:border-primary"
                  />
                </label>
              ))}
            </CardContent>
          </Card>

          {error && (
            <div className="p-3 rounded-[2px] bg-error-container border border-error/40 text-xs text-on-error-container">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Equipamento inicial de {selectedClass.label} incluído.
            </span>
            <Button type="submit" disabled={submitting} size="lg">
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting ? "Preparando Personagem..." : "Entrar na Mesa de Jogo"}
              </span>
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default function NewCharacterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center">
          <span className="font-mono text-xs text-on-surface-variant">
            Carregando criador de ficha...
          </span>
        </div>
      }
    >
      <NewCharacterContent params={params} />
    </Suspense>
  );
}
