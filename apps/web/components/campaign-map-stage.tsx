"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type {
  EncounterCombatant,
  ExplorationMapConfig,
  PartyPosition,
  TacticalGridConfig,
} from "@temple-of-dreams/shared";
import {
  Compass,
  Dices,
  Grid3X3,
  Heart,
  MapPin,
  Maximize2,
  Minimize2,
  Shield,
  Skull,
  Swords,
} from "lucide-react";
import type { MapRecord } from "@/lib/api";
import { Badge } from "@/components/ui/badge";

interface CampaignMapStageProps {
  maps: MapRecord[];
  activeMapId: string | null;
  partyPosition?: PartyPosition;
  heroName: string;
  heroHp?: { current: number; max: number };
  heroAc?: number;
  combatants?: EncounterCombatant[];
  tacticalUnlocked?: boolean;
  selectedTargetId?: string | null;
  canAttack?: boolean;
  busy: boolean;
  canRoll: boolean;
  onMoveExplorationNode: (mapId: string, targetNodeId: string) => void;
  onMoveTacticalCell: (mapId: string, x: number, y: number) => void;
  onSelectTarget?: (combatantId: string) => void;
  onAttackTarget?: (combatantId: string) => void;
  onEndTurn?: () => void;
  onQuickRoll: (formula: string) => void;
  onOpenDiceSelector: () => void;
}

const QUICK_ROLL_PRESETS = [
  { label: "d20 +5", formula: "1d20+5", title: "Teste padrão (1d20+5)" },
  { label: "Vantagem", formula: "2d20kh1+5", title: "Rolagem com Vantagem (2d20kh1+5)" },
  { label: "Desvantagem", formula: "2d20kl1+5", title: "Rolagem com Desvantagem (2d20kl1+5)" },
  { label: "Dano 1d8+3", formula: "1d8+3", title: "Rolagem de Dano (1d8+3)" },
] as const;

export function CampaignMapStage({
  maps,
  activeMapId,
  partyPosition,
  heroName,
  heroHp,
  heroAc,
  combatants,
  tacticalUnlocked = false,
  selectedTargetId,
  canAttack = false,
  busy,
  canRoll,
  onMoveExplorationNode,
  onMoveTacticalCell,
  onSelectTarget,
  onAttackTarget,
  onEndTurn,
  onQuickRoll,
  onOpenDiceSelector,
}: CampaignMapStageProps) {
  const explorationMap =
    maps.find((m) => m.mapType === "REGION" || m.mapType === "WORLD") ??
    maps[0];
  const tacticalMap = maps.find((m) => m.mapType === "TACTICAL_GRID");
  const hasActiveCombat = Boolean(combatants && combatants.length > 0);

  const [viewOverride, setViewOverride] = useState<
    "EXPLORATION" | "TACTICAL" | null
  >(null);
  const currentMap = maps.find((m) => m.id === activeMapId);
  const canShowTacticalTab = Boolean(
    tacticalMap && (hasActiveCombat || tacticalUnlocked),
  );
  const selectedView: "EXPLORATION" | "TACTICAL" =
    !canShowTacticalTab
      ? "EXPLORATION"
      : (viewOverride ??
        (hasActiveCombat || currentMap?.mapType === "TACTICAL_GRID"
          ? "TACTICAL"
          : "EXPLORATION"));
  const [showGrid, setShowGrid] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const expConfig = (explorationMap?.config ?? {}) as ExplorationMapConfig;
  const expNodes = Array.isArray(expConfig.nodes) ? expConfig.nodes : [];
  const currentNodeId =
    partyPosition?.node_id ?? expConfig.default_node_id ?? expNodes[0]?.id;
  const currentNode = expNodes.find((n) => n.id === currentNodeId);
  const revealedNodes = new Set(
    explorationMap?.fogOfWar?.revealed_node_ids ?? [],
  );

  const tacConfig = (tacticalMap?.config ?? {
    width: 16,
    height: 9,
    cell_size_ft: 5,
    blocked_cells: [],
  }) as TacticalGridConfig;
  const gridWidth = tacConfig.width ?? 16;
  const gridHeight = tacConfig.height ?? 9;
  const heroX = partyPosition?.x ?? 3;
  const heroY = partyPosition?.y ?? 4;

  const routeEdges: Array<{
    key: string;
    from: { x: number; y: number };
    to: { x: number; y: number };
    active: boolean;
  }> = [];
  const seenEdges = new Set<string>();
  for (const node of expNodes) {
    for (const targetId of node.connected_node_ids ?? []) {
      const edgeKey = [node.id, targetId].sort().join("--");
      if (seenEdges.has(edgeKey)) continue;
      seenEdges.add(edgeKey);
      const target = expNodes.find((n) => n.id === targetId);
      if (target) {
        routeEdges.push({
          key: edgeKey,
          from: { x: node.x, y: node.y },
          to: { x: target.x, y: target.y },
          active: node.id === currentNodeId || target.id === currentNodeId,
        });
      }
    }
  }

  const containerClass = isFullscreen
    ? "fixed inset-0 z-40 bg-surface flex flex-col"
    : "shrink-0 border-b border-outline-variant bg-surface-container-low flex flex-col";

  const mapCanvasClass = isFullscreen
    ? "relative flex-1 min-h-0 w-full bg-surface overflow-hidden select-none"
    : "relative w-full h-[210px] xl:h-[245px] bg-surface overflow-hidden select-none";

  return (
    <div className={containerClass}>
      {/* Map Header Controls */}
      <div className="px-4 py-2 shrink-0 border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewOverride("EXPLORATION")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[2px] border cursor-pointer transition-colors duration-120 ${
              selectedView === "EXPLORATION"
                ? "bg-primary-container border-primary/50 text-on-primary-container"
                : "bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mapa Regional</span>
          </button>

          {canShowTacticalTab && (
            <button
              type="button"
              onClick={() => setViewOverride("TACTICAL")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[2px] border cursor-pointer transition-colors duration-120 ${
                selectedView === "TACTICAL"
                  ? "bg-primary-container border-primary/50 text-on-primary-container"
                  : "bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mapa de Combate</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {selectedView === "TACTICAL" && (
            <button
              type="button"
              onClick={() => setShowGrid((prev) => !prev)}
              className="px-2 py-0.5 text-[11px] font-mono rounded-[2px] bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              Grade: {showGrid ? "Visível" : "Oculta"}
            </button>
          )}
          <Badge variant="secondary" className="font-mono">
            {selectedView === "EXPLORATION"
              ? (currentNode?.label ?? "Costa das Cinzas")
              : `Casa (${heroX}, ${heroY}) • 1,5m`}
          </Badge>
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[2px] bg-surface-container border border-outline-variant text-on-surface hover:border-primary/60 cursor-pointer transition-colors"
            title={
              isFullscreen
                ? "Sair da Tela Cheia (Esc)"
                : "Expandir mapa em tela cheia"
            }
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sair</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Tela Cheia</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Illustrated Exploration Map */}
      {selectedView === "EXPLORATION" && explorationMap && (
        <div className={mapCanvasClass}>
          <Image
            src={explorationMap.imageUrl ?? "/maps/costa-cinzenta-region.jpg"}
            alt={explorationMap.name}
            fill
            sizes={isFullscreen ? "100vw" : "(max-width: 1024px) 100vw, 60vw"}
            className="object-cover"
            priority
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-surface/75 via-transparent to-surface/25 pointer-events-none"
            aria-hidden="true"
          />

          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {routeEdges.map((edge) => (
              <line
                key={edge.key}
                x1={edge.from.x}
                y1={edge.from.y}
                x2={edge.to.x}
                y2={edge.to.y}
                stroke={edge.active ? "#C9973E" : "#685D4D"}
                strokeWidth={edge.active ? "0.7" : "0.45"}
                strokeDasharray="1.8 1.4"
                strokeOpacity={edge.active ? "0.95" : "0.65"}
              />
            ))}
          </svg>

          {expNodes.map((node) => {
            const isCurrent = node.id === currentNodeId;
            const isConnected =
              !isCurrent &&
              Boolean(
                currentNode?.connected_node_ids?.includes(node.id) ||
                  node.connected_node_ids?.includes(currentNodeId ?? ""),
              );
            const isRevealed =
              isCurrent || isConnected || revealedNodes.has(node.id);

            return (
              <button
                key={node.id}
                type="button"
                disabled={busy || !isConnected}
                onClick={() =>
                  onMoveExplorationNode(explorationMap.id, node.id)
                }
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 group ${
                  isConnected ? "cursor-pointer" : "cursor-default"
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full border flex items-center justify-center transition-transform duration-120 ${
                    isCurrent
                      ? "bg-primary border-on-primary-container text-on-primary scale-110"
                      : isConnected
                        ? "bg-secondary-container border-secondary text-on-secondary-container group-hover:scale-110 group-hover:border-primary"
                        : "bg-surface/85 border-outline-variant text-on-surface-variant opacity-75"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span
                  className={`px-2 py-0.5 rounded-[2px] text-[11px] font-medium whitespace-nowrap border ${
                    isCurrent
                      ? "bg-surface/95 border-primary text-on-primary-container"
                      : isConnected
                        ? "bg-surface/90 border-secondary/60 text-on-surface group-hover:border-primary"
                        : "bg-surface/80 border-outline-variant text-on-surface-variant"
                  }`}
                >
                  {isRevealed ? node.label : "Local Inexplorado"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Illustrated Tactical Battlemap */}
      {selectedView === "TACTICAL" && tacticalMap && (
        <div className={mapCanvasClass}>
          <Image
            src={tacticalMap.imageUrl ?? "/maps/santuario-nave-battlemap.jpg"}
            alt={tacticalMap.name}
            fill
            sizes={isFullscreen ? "100vw" : "(max-width: 1024px) 100vw, 60vw"}
            className="object-cover"
            priority
          />

          <div
            className="absolute inset-0 grid"
            style={{
              gridTemplateColumns: `repeat(${gridWidth}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${gridHeight}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: gridWidth * gridHeight }).map((_, idx) => {
              const x = idx % gridWidth;
              const y = Math.floor(idx / gridWidth);
              const heroCombatant = combatants?.find(
                (c) => c.kind === "PLAYER",
              );
              const liveHeroX = heroCombatant?.position?.x ?? heroX;
              const liveHeroY = heroCombatant?.position?.y ?? heroY;
              const isHero = x === liveHeroX && y === liveHeroY;

              const enemyAtCell = combatants?.find(
                (c) =>
                  c.kind === "ENEMY" &&
                  c.hpCurrent > 0 &&
                  c.position?.x === x &&
                  c.position?.y === y,
              );
              const defeatedEnemyAtCell = combatants?.find(
                (c) =>
                  c.kind === "ENEMY" &&
                  c.hpCurrent <= 0 &&
                  c.position?.x === x &&
                  c.position?.y === y,
              );
              const isBlocked = (tacConfig.blocked_cells ?? []).some(
                (c) => c.x === x && c.y === y,
              );
              const isSelectedEnemy =
                Boolean(enemyAtCell) && enemyAtCell?.id === selectedTargetId;

              return (
                <button
                  key={`${x}-${y}`}
                  type="button"
                  disabled={busy || isBlocked || isHero}
                  onClick={() => {
                    if (enemyAtCell) {
                      onSelectTarget?.(enemyAtCell.id);
                    } else {
                      onMoveTacticalCell(tacticalMap.id, x, y);
                    }
                  }}
                  title={
                    isHero
                      ? `${heroName} (${x}, ${y})`
                      : enemyAtCell
                        ? `${enemyAtCell.name} • HP ${enemyAtCell.hpCurrent}/${enemyAtCell.hpMax} • CA ${enemyAtCell.ac} (clique para mirar)`
                        : defeatedEnemyAtCell
                          ? `${defeatedEnemyAtCell.name} (derrotado)`
                          : isBlocked
                            ? "Pilar de pedra (bloqueado)"
                            : `Mover para casa (${x}, ${y})`
                  }
                  className={`relative flex items-center justify-center transition-colors duration-120 ${
                    showGrid ? "border border-on-surface/10" : ""
                  } ${
                    enemyAtCell
                      ? isSelectedEnemy
                        ? "bg-error/25 cursor-pointer"
                        : "hover:bg-error/20 cursor-pointer"
                      : !isBlocked && !isHero
                        ? "hover:bg-primary/25 cursor-pointer"
                        : "cursor-default"
                  }`}
                >
                  {isHero && (
                    <span
                      className={`${
                        isFullscreen ? "w-8 h-8" : "w-6 h-6"
                      } rounded-full bg-primary border-2 border-on-primary-container text-on-primary flex items-center justify-center`}
                    >
                      <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                  {enemyAtCell && (
                    <span
                      className={`${
                        isFullscreen ? "w-8 h-8" : "w-6 h-6"
                      } rounded-full bg-error border-2 ${
                        isSelectedEnemy
                          ? "border-primary scale-110"
                          : "border-on-error-container"
                      } text-on-error flex items-center justify-center transition-transform`}
                    >
                      <Skull className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                  {!enemyAtCell && defeatedEnemyAtCell && (
                    <span className="w-5 h-5 rounded-full bg-surface/70 border border-outline-variant text-on-surface-variant/60 flex items-center justify-center">
                      <Skull className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Fullscreen Tactical Action Bar (keeps 3D Dice Rolls & Hero Vitals accessible) */}
      {isFullscreen && (
        <div className="shrink-0 border-t border-outline-variant bg-surface-container-low px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-xs">
            <span className="font-headline text-sm text-on-surface">
              {heroName}
            </span>
            {heroHp && (
              <span className="inline-flex items-center gap-1.5 font-mono text-on-surface tabular-nums">
                <Heart className="h-3.5 w-3.5 text-error" aria-hidden="true" />
                {heroHp.current}/{heroHp.max} HP
              </span>
            )}
            {typeof heroAc === "number" && (
              <span className="inline-flex items-center gap-1.5 font-mono text-primary tabular-nums">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                CA {heroAc}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveCombat && selectedTargetId && onAttackTarget && (
              <button
                type="button"
                disabled={busy || !canAttack}
                onClick={() => onAttackTarget(selectedTargetId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-error text-on-error text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Atacar Alvo</span>
              </button>
            )}
            {hasActiveCombat && onEndTurn && (
              <button
                type="button"
                disabled={busy}
                onClick={onEndTurn}
                className="px-2.5 py-1 rounded-[2px] bg-surface-container border border-primary/60 text-primary text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                Encerrar Turno
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-on-surface-variant">
              <Dices className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Dados:
            </span>
            {QUICK_ROLL_PRESETS.map((preset) => (
              <button
                key={preset.formula}
                type="button"
                disabled={busy || !canRoll}
                onClick={() => onQuickRoll(preset.formula)}
                title={preset.title}
                className="px-2.5 py-1 rounded-[2px] bg-surface-container border border-outline-variant hover:border-primary text-on-surface text-xs cursor-pointer transition-colors"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              disabled={busy || !canRoll}
              onClick={onOpenDiceSelector}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-primary-container border border-primary/50 hover:border-primary text-on-primary-container text-xs cursor-pointer transition-colors"
            >
              <Dices className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mais Dados</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
