"use client";

import {
  Suspense,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpCircle,
  BookOpen,
  Check,
  Compass,
  Dices,
  Heart,
  Moon,
  Send,
  Sun,
  Swords,
} from "lucide-react";
import {
  fetchCampaignState,
  streamGmTurn,
  submitCampaignAction,
  type CampaignStateResponse,
  type CharacterRecord,
} from "@/lib/api";
import { getStoredToken } from "@/lib/auth";
import { CampaignEventEntry } from "@/components/campaign-event-entry";
import { CampaignMapStage } from "@/components/campaign-map-stage";
import {
  DiceRoller3DOverlay,
  type ActiveDiceRollVisual,
} from "@/components/dice-roller-3d";
import {
  DiceSelectorModal,
  isValidDiceFormula,
} from "@/components/dice-selector-modal";
import {
  SlashCommandMenu,
  filterSlashCommands,
  type SlashCommandItem,
} from "@/components/slash-command-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface CharacterSheetView {
  className?: string;
  species?: string;
  level?: number;
  abilities?: Record<string, number>;
  hp?: { current: number; max: number; temp?: number };
  conditions?: string[];
  inventory?: Array<{
    id: string;
    name: string;
    category: string;
    equipped?: boolean;
  }>;
  derived?: {
    proficiencyBonus?: number;
    armorClass?: number;
    initiative?: number;
    passivePerception?: number;
    spellSaveDc?: number;
  };
}

function asSheet(character: CharacterRecord | undefined): CharacterSheetView {
  return (character?.sheetData ?? {}) as CharacterSheetView;
}

const TURN_PHASE_LABELS: Record<string, string> = {
  FREE_PLAY: "Exploração Livre",
  AWAITING_ROLL: "Aguardando Rolagem",
  COMBAT_ACTIVE: "Em Combate",
  AI_GENERATING: "Mestre Narrando",
};

const RULESET_LABELS: Record<string, string> = {
  "dnd-2024": "D&D 2024",
};

const ABILITY_LABELS: Record<string, string> = {
  str: "FOR",
  dex: "DES",
  con: "CON",
  int: "INT",
  wis: "SAB",
  cha: "CAR",
};

const SPECIES_LABELS: Record<string, string> = {
  Human: "Humano",
  Elf: "Elfo",
  Dwarf: "Anão",
  Halfling: "Pequenino",
};

const CLASS_LABELS: Record<string, string> = {
  Fighter: "Guerreiro",
  Wizard: "Mago",
  Rogue: "Ladino",
  Cleric: "Clérigo",
};

const ENTITY_TYPE_LABELS: Record<string, string> = {
  NPC: "Personagem",
  LOCATION: "Local",
  QUEST: "Missão",
  FACTION: "Facção",
  ITEM: "Relíquia",
};

const INTERACTION_KIND_LABELS: Record<string, string> = {
  SKILL_CHECK: "Teste de Perícia",
  ABILITY_CHECK: "Teste de Atributo",
  SAVING_THROW: "Teste de Resistência",
  ATTACK_ROLL: "Jogada de Ataque",
  DAMAGE_ROLL: "Jogada de Dano",
  INITIATIVE: "Iniciativa",
  DEATH_SAVE: "Teste contra a Morte",
};

const QUICK_ROLL_PRESETS = [
  { label: "d20 +5", formula: "1d20+5", title: "Teste padrão (1d20+5)" },
  { label: "Vantagem", formula: "2d20kh1+5", title: "Rolagem com Vantagem (2d20kh1+5)" },
  { label: "Desvantagem", formula: "2d20kl1+5", title: "Rolagem com Desvantagem (2d20kl1+5)" },
  { label: "Dano 1d8+3", formula: "1d8+3", title: "Rolagem de Dano (1d8+3)" },
] as const;

const LOCATION_EXPLORE_ACTIONS: Record<
  string,
  Array<{ id: string; label: string; badge: string; isCombat?: boolean }>
> = {
  "vila-oakhaven": [
    { id: "TALK_ELIAS", label: "Conversar com Cronista Elias", badge: "Diálogo" },
  ],
  "estrada-neblina": [
    { id: "TRACK_SCOUTS", label: "Rastrear pegadas dos batedores", badge: "Sobrevivência • CD 11" },
  ],
  "portao-ruinas": [
    { id: "INSPECT_GATE", label: "Observar o Portão das Falésias", badge: "Percepção • CD 12" },
  ],
  "santuario-submerso": [
    { id: "SEARCH_ALTAR", label: "Examinar inscrições do santuário", badge: "Investigação • CD 12" },
    { id: "START_SANCTUARY_COMBAT", label: "Enfrentar invasores na Nave", badge: "Combate", isCombat: true },
  ],
};

function CampaignTableContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: campaignId } = use(params);
  const router = useRouter();

  const [state, setState] = useState<CampaignStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<"scene" | "combat" | "lorebook">(
    "scene",
  );
  const [intentText, setIntentText] = useState("");
  const [isOoc, setIsOoc] = useState(false);
  const [activeRollVisual, setActiveRollVisual] =
    useState<ActiveDiceRollVisual | null>(null);
  const [diceModalOpen, setDiceModalOpen] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [slashMenuDismissed, setSlashMenuDismissed] = useState(false);
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);
  const [streamingNarration, setStreamingNarration] = useState<{
    status: string;
    text: string;
  } | null>(null);
  const eventsEndRef = useRef<HTMLDivElement | null>(null);
  const intentInputRef = useRef<HTMLInputElement | null>(null);
  const narrateAfterRollRef = useRef(false);

  const loadState = useCallback(async () => {
    try {
      const data = await fetchCampaignState(campaignId);
      setState(data);
      setError(null);
      return data;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar o estado da campanha.",
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login");
      return;
    }
    let cancelled = false;
    void fetchCampaignState(campaignId)
      .then((data) => {
        if (!cancelled) {
          setState(data);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar o estado da campanha.",
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [campaignId, router]);

  const activeCharacter = state?.characters[0];
  const sheet = asSheet(activeCharacter);

  const itemNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of sheet.inventory ?? []) {
      map[item.id] = item.name;
    }
    return map;
  }, [sheet.inventory]);

  const currentLocationLabel = useMemo(() => {
    const locationId = state?.campaign.sceneState.location_id;
    if (!locationId) return "Desconhecido";
    for (const m of state?.maps ?? []) {
      const cfg = m.config as { nodes?: Array<{ id: string; label: string }> };
      const match = cfg.nodes?.find((n) => n.id === locationId);
      if (match) return match.label;
    }
    return locationId;
  }, [state]);

  const eventsCount = state?.events.length ?? 0;
  useEffect(() => {
    if (eventsCount > 0) {
      eventsEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [eventsCount]);

  async function dispatchAction(
    command: Parameters<typeof submitCampaignAction>[1],
  ) {
    if (!state) return;
    setBusy(true);
    setError(null);

    try {
      await submitCampaignAction(campaignId, command);
      await loadState();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível concluir a ação. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }

  const filteredSlashCommands = useMemo(
    () => (slashMenuDismissed ? [] : filterSlashCommands(intentText)),
    [intentText, slashMenuDismissed],
  );
  const activeSlashIndex =
    filteredSlashCommands.length > 0
      ? Math.min(slashSelectedIndex, filteredSlashCommands.length - 1)
      : 0;

  async function runGmStream(params: {
    expectedVersion: number;
    characterId: string;
    mode: "INTENT" | "NARRATE_LAST_EVENT";
    text?: string;
    isOoc?: boolean;
  }) {
    setBusy(true);
    setError(null);
    setStreamingNarration({
      status:
        params.mode === "NARRATE_LAST_EVENT"
          ? "Mestre narrando desfecho..."
          : "Mestre ouvindo sua ação...",
      text: "",
    });

    try {
      await streamGmTurn(
        campaignId,
        {
          expectedVersion: params.expectedVersion,
          characterId: params.characterId,
          mode: params.mode,
          text: params.text,
          isOoc: params.isOoc ?? false,
        },
        (ev) => {
          if (ev.type === "status") {
            setStreamingNarration((prev) => ({
              status: ev.message,
              text: prev?.text ?? "",
            }));
          } else if (ev.type === "delta") {
            setStreamingNarration((prev) => ({
              status: prev?.status ?? "Mestre narrando...",
              text: `${prev?.text ?? ""}${ev.text}`,
            }));
            eventsEndRef.current?.scrollIntoView({ behavior: "smooth" });
          } else if (ev.type === "error") {
            setError(ev.message);
          }
        },
      );
      await loadState();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao comunicar com o Mestre IA.",
      );
    } finally {
      setStreamingNarration(null);
      setBusy(false);
    }
  }

  async function executeIntentOrCommand(rawText: string) {
    if (!state || !activeCharacter) return;
    const text = rawText.trim();
    if (!text) return;

    // /dados -> abre o modal seletor
    if (/^\/dados$/i.test(text)) {
      setIntentText("");
      setDiceModalOpen(true);
      return;
    }

    // /descanso curto | /descanso longo
    const restMatch = /^\/descanso\s+(curto|longo)$/i.exec(text);
    if (restMatch) {
      setIntentText("");
      const restType = restMatch[1]?.toLowerCase() === "longo" ? "LONG" : "SHORT";
      await dispatchAction({
        type: "REST",
        expectedVersion: state.campaign.version,
        characterId: activeCharacter.id,
        restType,
      });
      return;
    }

    // /ooc <mensagem> | /fora <mensagem>
    const oocMatch = /^\/(?:ooc|fora)\s+(.+)$/i.exec(text);
    if (oocMatch && oocMatch[1]) {
      setIntentText("");
      await runGmStream({
        expectedVersion: state.campaign.version,
        characterId: activeCharacter.id,
        mode: "INTENT",
        text: oocMatch[1].trim(),
        isOoc: true,
      });
      return;
    }

    // /r, /roll, /rolar
    const rollCmdMatch = /^\/(?:r|roll|rolar)(?:\s+(.*))?$/i.exec(text);
    if (rollCmdMatch) {
      const rawFormula = (rollCmdMatch[1] ?? "").trim();
      if (!rawFormula) {
        setIntentText("");
        setDiceModalOpen(true);
        return;
      }
      const normalizedFormula = rawFormula.replace(/\s+/g, "");
      if (!isValidDiceFormula(normalizedFormula)) {
        setError(
          `Fórmula de dado inválida ("${rawFormula}"). Use formatos como /r 1d20+5, /r 2d20kh1+3 ou /r 1d100.`,
        );
        return;
      }
      setIntentText("");
      await handleQuickRoll(normalizedFormula);
      return;
    }

    setIntentText("");
    await runGmStream({
      expectedVersion: state.campaign.version,
      characterId: activeCharacter.id,
      mode: "INTENT",
      text,
      isOoc,
    });
  }

  function handleSelectSlashCommand(item: SlashCommandItem) {
    if (item.executeImmediately) {
      setSlashMenuDismissed(true);
      void executeIntentOrCommand(item.insertText);
      return;
    }
    setIntentText(item.insertText);
    setSlashMenuDismissed(true);
    setSlashSelectedIndex(0);
    intentInputRef.current?.focus();
  }

  async function handleSendIntent(event: React.FormEvent) {
    event.preventDefault();
    if (!state || !activeCharacter || !intentText.trim()) return;
    setSlashMenuDismissed(false);
    await executeIntentOrCommand(intentText);
  }

  async function handleQuickRoll(formula: string, narrateAfter = false) {
    if (!state || !activeCharacter) return;
    const rollId = Date.now();
    narrateAfterRollRef.current =
      narrateAfter || state.campaign.turnPhase === "AWAITING_ROLL";
    setBusy(true);
    setError(null);
    setActiveRollVisual({ rollId, phase: "rolling", formula });

    try {
      const response = await submitCampaignAction(campaignId, {
        type: "ROLL_DICE",
        expectedVersion: state.campaign.version,
        characterId: activeCharacter.id,
        formula,
      });

      const rollPayload = (response.event.payload.roll ?? {}) as {
        total?: number;
        rolls?: number[];
        kept?: number[];
        modifier?: number;
        isCriticalSuccess?: boolean;
        isCriticalFailure?: boolean;
      };

      setActiveRollVisual({
        rollId,
        phase: "landed",
        formula,
        total: rollPayload.total,
        rolls: rollPayload.rolls,
        kept: rollPayload.kept,
        modifier: rollPayload.modifier,
        isCriticalSuccess: rollPayload.isCriticalSuccess,
        isCriticalFailure: rollPayload.isCriticalFailure,
      });
      // Do NOT call loadState() here — wait for DiceRoller3DOverlay onSettled so the journal never spoils the roll!
    } catch (err) {
      setActiveRollVisual(null);
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao executar rolagem no servidor.",
      );
      setBusy(false);
    }
  }

  async function handleCombatAttack(targetId: string) {
    if (!state || !activeCharacter) return;
    const rollId = Date.now();
    narrateAfterRollRef.current = true;
    setBusy(true);
    setError(null);
    setActiveRollVisual({ rollId, phase: "rolling", formula: "1d20" });

    try {
      const response = await submitCampaignAction(campaignId, {
        type: "COMBAT_ATTACK",
        expectedVersion: state.campaign.version,
        characterId: activeCharacter.id,
        targetId,
      });

      const rollPayload = (response.event.payload.roll ?? {}) as {
        formula?: string;
        total?: number;
        rolls?: number[];
        kept?: number[];
        modifier?: number;
        isCriticalSuccess?: boolean;
        isCriticalFailure?: boolean;
      };

      setActiveRollVisual({
        rollId,
        phase: "landed",
        formula: rollPayload.formula ?? "1d20",
        total: rollPayload.total,
        rolls: rollPayload.rolls,
        kept: rollPayload.kept,
        modifier: rollPayload.modifier,
        isCriticalSuccess: rollPayload.isCriticalSuccess,
        isCriticalFailure: rollPayload.isCriticalFailure,
      });
    } catch (err) {
      setActiveRollVisual(null);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível realizar o ataque.",
      );
      setBusy(false);
    }
  }

  async function handleStartSanctuaryCombat() {
    if (!state || !activeCharacter) return;
    setRightTab("combat");
    await dispatchAction({
      type: "START_ENCOUNTER",
      expectedVersion: state.campaign.version,
      characterId: activeCharacter.id,
    });
  }

  async function handleEndTurn() {
    if (!state || !activeCharacter) return;
    await dispatchAction({
      type: "END_TURN",
      expectedVersion: state.campaign.version,
      combatantId: activeCharacter.id,
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center">
        <span className="font-mono text-xs text-on-surface-variant">
          Abrindo sua mesa...
        </span>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center gap-4 px-6">
        <p className="text-sm text-on-error-container">
          {error ?? "Campanha não encontrada."}
        </p>
        <Link href="/campaigns">
          <Button variant="outline">Voltar às Campanhas</Button>
        </Link>
      </div>
    );
  }

  const hpCurrent = sheet.hp?.current ?? 0;
  const hpMax = sheet.hp?.max ?? 1;
  const hpPercent = Math.min(100, Math.round((hpCurrent / hpMax) * 100));

  const encounterCombatants = state.activeEncounter?.initiativeOrder ?? [];
  const activeCombatant =
    state.activeEncounter &&
    encounterCombatants[state.activeEncounter.activeTurnIndex];
  const heroCombatant = encounterCombatants.find(
    (c) => c.id === activeCharacter?.id,
  );
  const livingEnemies = encounterCombatants.filter(
    (c) => c.kind === "ENEMY" && c.hpCurrent > 0,
  );
  const effectiveTargetId =
    livingEnemies.find((e) => e.id === selectedTargetId)?.id ??
    livingEnemies[0]?.id ??
    null;
  const isPlayerTurn =
    Boolean(activeCharacter) && activeCombatant?.id === activeCharacter?.id;
  const canAttackNow =
    isPlayerTurn &&
    Boolean(effectiveTargetId) &&
    heroCombatant?.actionEconomy.actionUsed === false;

  const currentLocationId =
    state.campaign.sceneState.location_id ?? "vila-oakhaven";
  const locationActions = LOCATION_EXPLORE_ACTIONS[currentLocationId] ?? [];

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-surface text-on-surface">
      {activeRollVisual && (
        <DiceRoller3DOverlay
          key={activeRollVisual.rollId}
          roll={activeRollVisual}
          onSettled={() => {
            const shouldNarrate = narrateAfterRollRef.current;
            narrateAfterRollRef.current = false;
            void loadState().then((fresh) => {
              if (shouldNarrate && fresh && activeCharacter) {
                void runGmStream({
                  expectedVersion: fresh.campaign.version,
                  characterId: activeCharacter.id,
                  mode: "NARRATE_LAST_EVENT",
                });
              } else {
                setBusy(false);
              }
            });
          }}
          onDismiss={() => {
            setActiveRollVisual(null);
            setBusy(false);
          }}
        />
      )}
      <DiceSelectorModal
        open={diceModalOpen}
        busy={busy}
        onClose={() => setDiceModalOpen(false)}
        onRoll={(formula) => void handleQuickRoll(formula)}
      />
      {/* Barra Superior Compacta (52px) */}
      <header className="h-[52px] shrink-0 border-b border-outline-variant bg-surface-container-low px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/campaigns"
            className="text-on-surface-variant hover:text-on-surface transition-colors"
            title="Voltar às Campanhas"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <h1 className="font-headline text-base tracking-[0.4px] text-on-surface truncate">
            {state.campaign.title}
          </h1>
          <Badge variant="default">
            {RULESET_LABELS[state.campaign.rulesetId] ??
              state.campaign.rulesetId.toUpperCase()}
          </Badge>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-on-secondary-container"
            title="Seu progresso é salvo automaticamente a cada ação"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Progresso salvo
          </span>
          <Badge variant="secondary">
            {TURN_PHASE_LABELS[state.campaign.turnPhase] ??
              state.campaign.turnPhase}
          </Badge>
        </div>
      </header>

      {error && (
        <div className="px-4 py-2 bg-error-container border-b border-error/40 text-xs text-on-error-container">
          {error}
        </div>
      )}

      {/* Split View de 3 Colunas (Viewport-Locked em Desktop) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_300px] min-h-0 lg:overflow-hidden">
        {/* Coluna Esquerda (280px): Ficha Rápida */}
        <aside className="border-b lg:border-b-0 lg:border-r border-outline-variant bg-surface-container-low flex flex-col lg:min-h-0 lg:overflow-y-auto">
          {!activeCharacter ? (
            <div className="p-5 flex flex-col gap-3">
              <p className="text-xs text-on-surface-variant">
                Nenhum personagem criado nesta campanha ainda.
              </p>
              <Link href={`/campaigns/${campaignId}/characters/new`}>
                <Button size="sm" className="w-full">
                  Criar Ficha D&amp;D 2024
                </Button>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {/* Cabeçalho da Ficha */}
              <div className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-headline text-lg text-on-surface">
                      {activeCharacter.name}
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      {(sheet.species && SPECIES_LABELS[sheet.species]) ||
                        sheet.species}{" "}
                      •{" "}
                      {(sheet.className && CLASS_LABELS[sheet.className]) ||
                        sheet.className}{" "}
                      Nv.{activeCharacter.level}
                    </p>
                  </div>
                  <Badge variant="default">
                    +{sheet.derived?.proficiencyBonus ?? 2} PROF
                  </Badge>
                </div>

                {/* Barra de HP */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 text-on-surface-variant">
                      <Heart className="h-3.5 w-3.5 text-error" />
                      Pontos de Vida
                    </span>
                    <span className="font-mono font-semibold text-on-surface tabular-nums">
                      {hpCurrent} / {hpMax}
                    </span>
                  </div>
                  <div className="h-1.5 bg-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-secondary transition-all duration-200"
                      style={{ width: `${hpPercent}%` }}
                    />
                  </div>
                </div>

                {/* CA / Iniciativa / Percepção */}
                <div className="grid grid-cols-3 divide-x divide-outline-variant border border-outline-variant bg-surface">
                  <div className="p-2 flex flex-col items-center">
                    <span className="text-[10px] uppercase text-on-surface-variant">
                      CA
                    </span>
                    <span className="font-mono text-base font-semibold text-primary tabular-nums">
                      {sheet.derived?.armorClass ?? 10}
                    </span>
                  </div>
                  <div className="p-2 flex flex-col items-center">
                    <span className="text-[10px] uppercase text-on-surface-variant">
                      INIC
                    </span>
                    <span className="font-mono text-base font-semibold text-on-surface tabular-nums">
                      {(sheet.derived?.initiative ?? 0) >= 0 ? "+" : ""}
                      {sheet.derived?.initiative ?? 0}
                    </span>
                  </div>
                  <div className="p-2 flex flex-col items-center">
                    <span className="text-[10px] uppercase text-on-surface-variant">
                      PERC
                    </span>
                    <span className="font-mono text-base font-semibold text-on-surface tabular-nums">
                      {sheet.derived?.passivePerception ?? 10}
                    </span>
                  </div>
                </div>
              </div>

              {/* Atributos */}
              <div className="p-4 grid grid-cols-3 gap-2">
                {Object.entries(sheet.abilities ?? {}).map(([key, score]) => (
                  <div
                    key={key}
                    className="py-1.5 px-2 border border-outline-variant bg-surface flex flex-col items-center"
                  >
                    <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                      {ABILITY_LABELS[key] ?? key}
                    </span>
                    <span className="font-mono text-sm font-semibold text-on-surface tabular-nums">
                      {score}
                    </span>
                  </div>
                ))}
              </div>

              {/* Inventário com Equipar/Desequipar */}
              <div className="p-4 flex flex-col gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-on-surface-variant">
                  Equipamento
                </span>
                <div className="flex flex-col gap-1.5">
                  {(sheet.inventory ?? []).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-xs py-1 border-b border-outline-variant/50 last:border-b-0"
                    >
                      <span className="text-on-surface truncate">
                        {item.name}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void dispatchAction({
                            type: "EQUIP_ITEM",
                            expectedVersion: state.campaign.version,
                            characterId: activeCharacter.id,
                            itemId: item.id,
                            equipped: !item.equipped,
                          })
                        }
                        className={`px-2 py-0.5 rounded-[2px] font-mono text-[10px] border cursor-pointer transition-colors ${
                          item.equipped
                            ? "bg-primary-container border-primary/50 text-on-primary-container"
                            : "bg-surface border-outline-variant text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {item.equipped ? "Equipado" : "Equipar"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Descansos & Level-Up */}
              <div className="p-4 flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void dispatchAction({
                        type: "REST",
                        expectedVersion: state.campaign.version,
                        characterId: activeCharacter.id,
                        restType: "SHORT",
                      })
                    }
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Desc. Curto</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void dispatchAction({
                        type: "REST",
                        expectedVersion: state.campaign.version,
                        characterId: activeCharacter.id,
                        restType: "LONG",
                      })
                    }
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Desc. Longo</span>
                  </Button>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void dispatchAction({
                      type: "LEVEL_UP",
                      expectedVersion: state.campaign.version,
                      characterId: activeCharacter.id,
                    })
                  }
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Subir de Nível</span>
                </Button>
              </div>
            </div>
          )}
        </aside>

        {/* Coluna Central: Mapa Ilustrado + Diário Editorial + Barra de Ação */}
        <main className="flex flex-col min-w-0 min-h-0 lg:overflow-hidden bg-surface">
          {/* Mapa de Exploração & Battlemap Tático Ilustrados */}
          <CampaignMapStage
            maps={state.maps}
            activeMapId={state.campaign.sceneState.active_map_id}
            partyPosition={state.campaign.sceneState.party_position}
            heroName={activeCharacter?.name ?? "Herói"}
            heroHp={sheet.hp ? { current: hpCurrent, max: hpMax } : undefined}
            heroAc={sheet.derived?.armorClass}
            combatants={
              state.activeEncounter ? encounterCombatants : undefined
            }
            tacticalUnlocked={currentLocationId === "santuario-submerso"}
            selectedTargetId={effectiveTargetId}
            canAttack={canAttackNow}
            busy={busy}
            canRoll={Boolean(activeCharacter)}
            onMoveExplorationNode={(mapId, targetNodeId) =>
              void dispatchAction({
                type: "MOVE_PARTY",
                expectedVersion: state.campaign.version,
                mapId,
                targetNodeId,
              })
            }
            onMoveTacticalCell={(mapId, x, y) =>
              void dispatchAction({
                type: "MOVE_PARTY",
                expectedVersion: state.campaign.version,
                mapId,
                targetX: x,
                targetY: y,
              })
            }
            onSelectTarget={(combatantId) => setSelectedTargetId(combatantId)}
            onAttackTarget={(combatantId) =>
              void handleCombatAttack(combatantId)
            }
            onEndTurn={() => void handleEndTurn()}
            onQuickRoll={(formula) => void handleQuickRoll(formula)}
            onOpenDiceSelector={() => setDiceModalOpen(true)}
          />

          {/* Diário Narrativo (Scroll interno, sem scroll na página inteira) */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="px-6 py-4 max-w-3xl w-full mx-auto flex flex-col gap-4">
              {state.events.map((ev) => (
                <CampaignEventEntry
                  key={ev.id}
                  event={ev}
                  itemNamesById={itemNamesById}
                />
              ))}

              {streamingNarration && (
                <article className="pb-5 border-b border-primary/40 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
                      {streamingNarration.status}
                    </span>
                    <span className="font-mono text-[10px] text-on-secondary-container">
                      ao vivo
                    </span>
                  </div>
                  <p className="font-narrative text-[16px] leading-[27px] text-on-surface text-pretty">
                    {streamingNarration.text || "..."}
                    <span
                      className="inline-block w-1.5 h-4 ml-1 bg-primary align-middle animate-pulse"
                      aria-hidden="true"
                    />
                  </p>
                </article>
              )}

              {/* Card de Rolagem Pendente (se AWAITING_ROLL) */}
              {state.campaign.turnPhase === "AWAITING_ROLL" &&
                state.campaign.pendingInteraction && (
                  <Card className="p-4 border-primary flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-sm font-semibold text-primary">
                        Teste Pendente •{" "}
                        {INTERACTION_KIND_LABELS[
                          state.campaign.pendingInteraction.kind
                        ] ?? state.campaign.pendingInteraction.kind}
                      </span>
                      <Badge variant="default">
                        {"dc" in state.campaign.pendingInteraction
                          ? `CD ${state.campaign.pendingInteraction.dc}`
                          : "AGUARDANDO ROLAGEM"}
                      </Badge>
                    </div>
                    {"reason" in state.campaign.pendingInteraction && (
                      <p className="text-xs text-on-surface-variant">
                        {state.campaign.pendingInteraction.reason}
                      </p>
                    )}
                    <Button
                      disabled={busy || !activeCharacter}
                      onClick={() => void handleQuickRoll("1d20")}
                    >
                      <Dices className="h-4 w-4" aria-hidden="true" />
                      <span>Rolar d20</span>
                    </Button>
                  </Card>
                )}
              <div ref={eventsEndRef} />
            </div>
          </div>

          {/* Barra de Ação Fixa na Base */}
          <div className="border-t border-outline-variant bg-surface-container-low px-4 py-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-on-surface-variant mr-1">
                  Dados rápidos:
                </span>
                {QUICK_ROLL_PRESETS.map((preset) => (
                  <button
                    key={preset.formula}
                    type="button"
                    disabled={busy || !activeCharacter}
                    onClick={() => void handleQuickRoll(preset.formula)}
                    title={preset.title}
                    className="px-2 py-1 rounded-[2px] bg-surface-container border border-outline-variant hover:border-primary/60 text-[11px] text-on-surface cursor-pointer transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy || !activeCharacter}
                  onClick={() => setDiceModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-primary-container border border-primary/50 hover:border-primary text-[11px] text-on-primary-container cursor-pointer transition-colors"
                  title="Escolher qualquer dado ou fórmula (atalho: /r no chat)"
                >
                  <Dices className="h-3 w-3" aria-hidden="true" />
                  <span>Mais Dados</span>
                </button>
              </div>

              <label
                className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant cursor-pointer"
                title="Envie comentários ou dúvidas fora da narrativa do personagem"
              >
                <input
                  type="checkbox"
                  checked={isOoc}
                  onChange={(e) => setIsOoc(e.target.checked)}
                  className="accent-primary"
                />
                <span>Fora do personagem</span>
              </label>
            </div>

            <form
              onSubmit={handleSendIntent}
              className="relative flex items-center gap-2"
            >
              <SlashCommandMenu
                items={filteredSlashCommands}
                selectedIndex={activeSlashIndex}
                onSelect={handleSelectSlashCommand}
                onHover={setSlashSelectedIndex}
              />
              <input
                ref={intentInputRef}
                type="text"
                value={intentText}
                onChange={(e) => {
                  setIntentText(e.target.value);
                  setSlashMenuDismissed(false);
                  setSlashSelectedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (filteredSlashCommands.length === 0) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSlashSelectedIndex(
                      (activeSlashIndex + 1) % filteredSlashCommands.length,
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSlashSelectedIndex(
                      (activeSlashIndex - 1 + filteredSlashCommands.length) %
                        filteredSlashCommands.length,
                    );
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setSlashMenuDismissed(true);
                  } else if (e.key === "Tab") {
                    e.preventDefault();
                    const picked = filteredSlashCommands[activeSlashIndex];
                    if (picked) handleSelectSlashCommand(picked);
                  } else if (e.key === "Enter") {
                    const picked = filteredSlashCommands[activeSlashIndex];
                    if (picked && intentText !== picked.insertText) {
                      e.preventDefault();
                      handleSelectSlashCommand(picked);
                    }
                  }
                }}
                disabled={busy || !activeCharacter}
                placeholder={
                  activeCharacter
                    ? "Descreva sua ação ou digite / para ver os comandos..."
                    : "Crie uma ficha na barra lateral para começar..."
                }
                className="flex-1 h-9 px-3 rounded-[2px] bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
              />
              <Button
                type="submit"
                disabled={busy || !activeCharacter || !intentText.trim()}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enviar</span>
              </Button>
            </form>
          </div>
        </main>

        {/* Coluna Direita (300px): Cena / Combate / Lorebook */}
        <aside className="border-t lg:border-t-0 lg:border-l border-outline-variant bg-surface-container-low flex flex-col lg:min-h-0 lg:overflow-y-auto">
          <div className="grid grid-cols-3 border-b border-outline-variant">
            {(
              [
                { id: "scene", label: "Cena", icon: Compass },
                { id: "combat", label: "Combate", icon: Swords },
                { id: "lorebook", label: "Mundo", icon: BookOpen },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRightTab(tab.id)}
                  className={`py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1 border-b-2 cursor-pointer transition-colors ${
                    rightTab === tab.id
                      ? "border-primary text-primary bg-surface-container"
                      : "border-transparent text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 flex flex-col gap-4 text-xs">
            {rightTab === "scene" && (
              <>
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] uppercase text-primary">
                    Local Atual
                  </span>
                  <p className="text-sm font-medium text-on-surface">
                    {currentLocationLabel}
                  </p>
                  <p className="font-narrative text-sm text-on-surface-variant leading-5">
                    {state.campaign.sceneState.description}
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-3 border-t border-outline-variant">
                  <span className="font-mono text-[10px] uppercase text-primary">
                    Ações de Exploração
                  </span>
                  {!activeCharacter ? (
                    <p className="text-on-surface-variant">
                      Crie seu personagem para interagir com o local.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {locationActions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          disabled={
                            busy ||
                            state.campaign.turnPhase === "AWAITING_ROLL" ||
                            (act.isCombat && Boolean(state.activeEncounter))
                          }
                          onClick={() => {
                            if (act.isCombat) {
                              void handleStartSanctuaryCombat();
                            } else {
                              void dispatchAction({
                                type: "EXPLORE_ACTION",
                                expectedVersion: state.campaign.version,
                                characterId: activeCharacter.id,
                                actionId: act.id,
                              });
                            }
                          }}
                          className="w-full text-left px-3 py-2 rounded-[2px] border border-outline-variant bg-surface hover:border-primary/60 disabled:opacity-50 cursor-pointer transition-colors flex flex-col gap-1"
                        >
                          <span className="text-xs font-medium text-on-surface">
                            {act.label}
                          </span>
                          <span className="font-mono text-[10px] text-primary">
                            {act.badge}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5 pt-3 border-t border-outline-variant">
                  <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                    Atmosfera da Cena
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(state.campaign.sceneState.tags ?? []).map((tag) => (
                      <Badge key={tag} variant="outline">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              </>
            )}

            {rightTab === "combat" && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase text-primary">
                    Iniciativa &amp; Encontro
                  </span>
                  <Badge
                    variant={state.activeEncounter ? "destructive" : "outline"}
                  >
                    {state.activeEncounter
                      ? `RODADA ${state.activeEncounter.round}`
                      : "EXPLORAÇÃO"}
                  </Badge>
                </div>

                {!state.activeEncounter ? (
                  <>
                    <p className="text-on-surface-variant leading-5">
                      Nenhum combate em andamento. Quando um confronto começar
                      durante sua exploração, a ordem de iniciativa e as ações
                      táticas aparecerão aqui.
                    </p>
                    {currentLocationId === "santuario-submerso" && (
                      <Button
                        size="sm"
                        disabled={busy || !activeCharacter}
                        onClick={() => void handleStartSanctuaryCombat()}
                      >
                        <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Enfrentar Invasores na Nave</span>
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    {/* Economia de Ações do Jogador */}
                    {heroCombatant && (
                      <div className="p-2.5 border border-outline-variant bg-surface flex items-center justify-between gap-2">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                            Seu Turno
                          </span>
                          <span className="text-xs font-medium text-on-surface">
                            {heroCombatant.actionEconomy.actionUsed
                              ? "Ação usada"
                              : "Ação disponível"}
                          </span>
                        </div>
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                            Movimento
                          </span>
                          <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                            {(
                              heroCombatant.actionEconomy.movementRemainingFt *
                              0.3
                            ).toFixed(1)}
                            m
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Ordem de Iniciativa */}
                    <div className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                        Ordem de Iniciativa
                      </span>
                      {encounterCombatants.map((c, idx) => {
                        const isActive =
                          idx === state.activeEncounter?.activeTurnIndex;
                        const isEnemy = c.kind === "ENEMY";
                        const isSelected = c.id === effectiveTargetId;
                        const defeated = c.hpCurrent <= 0;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            disabled={!isEnemy || defeated}
                            onClick={() => {
                              if (isEnemy && !defeated) {
                                setSelectedTargetId(c.id);
                              }
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-[2px] border flex items-center justify-between gap-2 transition-colors ${
                              isSelected && isEnemy
                                ? "border-error bg-error-container/30"
                                : isActive
                                  ? "border-primary bg-primary-container/25"
                                  : "border-outline-variant bg-surface"
                            } ${
                              isEnemy && !defeated
                                ? "cursor-pointer hover:border-error/80"
                                : "cursor-default"
                            } ${defeated ? "opacity-50 line-through" : ""}`}
                          >
                            <div className="flex flex-col min-w-0">
                              <span className="text-xs font-medium text-on-surface truncate">
                                {c.name}
                              </span>
                              <span className="font-mono text-[10px] text-on-surface-variant">
                                Inic. {c.initiative} • CA {c.ac}
                              </span>
                            </div>
                            <span className="font-mono text-xs font-semibold tabular-nums text-on-surface shrink-0">
                              {c.hpCurrent}/{c.hpMax} HP
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Ações de Combate */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
                      <Button
                        size="sm"
                        disabled={busy || !canAttackNow || !effectiveTargetId}
                        onClick={() => {
                          if (effectiveTargetId) {
                            void handleCombatAttack(effectiveTargetId);
                          }
                        }}
                      >
                        <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Atacar{" "}
                          {livingEnemies.find((e) => e.id === effectiveTargetId)
                            ?.name ?? "Alvo"}
                        </span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy || !isPlayerTurn}
                        onClick={() => void handleEndTurn()}
                      >
                        <span>Encerrar Turno</span>
                      </Button>
                      <p className="text-[11px] text-on-surface-variant leading-4">
                        Dica: clique em uma casa livre no Mapa de Combate para
                        mover ou em um inimigo para selecioná-lo.
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}

            {rightTab === "lorebook" && (
              <div className="flex flex-col gap-3">
                <span className="font-mono text-[10px] uppercase text-primary">
                  Personagens, Locais &amp; Missões ({state.worldEntities.length})
                </span>
                {state.worldEntities.map((entity) => (
                  <div
                    key={entity.id}
                    className="pb-3 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-on-surface">
                        {entity.name}
                      </span>
                      <Badge variant="secondary">
                        {ENTITY_TYPE_LABELS[entity.entityType] ??
                          entity.entityType}
                      </Badge>
                    </div>
                    <p className="text-on-surface-variant leading-5">
                      {entity.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function CampaignTablePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center">
          <span className="font-mono text-xs text-on-surface-variant">
            Carregando mesa de jogo...
          </span>
        </div>
      }
    >
      <CampaignTableContent params={params} />
    </Suspense>
  );
}
