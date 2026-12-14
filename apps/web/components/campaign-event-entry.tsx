import {
  ArrowUpCircle,
  Compass,
  Dices,
  Moon,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Trophy,
} from "lucide-react";
import type { CampaignEventItem } from "@/lib/api";
import { Badge } from "@/components/ui/badge";

interface DicePayload {
  formula?: string;
  rolls?: number[];
  kept?: number[];
  modifier?: number;
  total?: number;
  isCriticalSuccess?: boolean;
  isCriticalFailure?: boolean;
}

interface CampaignEventEntryProps {
  event: CampaignEventItem;
  itemNamesById: Record<string, string>;
}

const EVENT_LABELS: Record<string, string> = {
  GM_NARRATION: "Narrador",
  PLAYER_INTENT: "Sua Ação",
  DICE_ROLLED: "Rolagem de Dados",
  MAP_MOVED: "Deslocamento",
  STATE_MUTATED: "Ficha Atualizada",
  ROLL_REQUESTED: "Teste Solicitado",
  COMBAT_STARTED: "Combate Iniciado",
  COMBAT_ENDED: "Combate Encerrado",
};

function formatModifier(modifier: number): string {
  if (modifier > 0) return ` + ${modifier}`;
  if (modifier < 0) return ` - ${Math.abs(modifier)}`;
  return "";
}

export function CampaignEventEntry({
  event,
  itemNamesById,
}: CampaignEventEntryProps) {
  const payload = event.payload;
  const label = EVENT_LABELS[event.eventType] ?? event.eventType;
  const time = new Date(event.createdAt).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (event.eventType === "GM_NARRATION" && typeof payload.text === "string") {
    return (
      <article className="pb-5 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
            {label}
          </span>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {time}
          </span>
        </div>
        <p className="font-narrative text-[16px] leading-[27px] text-on-surface text-pretty">
          {payload.text}
        </p>
      </article>
    );
  }

  if (event.eventType === "PLAYER_INTENT" && typeof payload.text === "string") {
    const isOoc = payload.isOoc === true;
    return (
      <article className="pb-4 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-on-secondary-container">
            {isOoc ? "Fora do Personagem" : label}
          </span>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {time}
          </span>
        </div>
        <p
          className={`text-sm leading-6 pl-3 border-l-2 ${
            isOoc
              ? "border-warning text-on-warning-container"
              : "border-secondary text-on-surface"
          }`}
        >
          {payload.text}
        </p>
      </article>
    );
  }

  if (event.eventType === "DICE_ROLLED") {
    const roll = (payload.roll ?? {}) as DicePayload;
    const resolution = payload.resolution as
      | { success?: boolean; summary?: string }
      | undefined;
    const attack = payload.attack as
      | {
          weaponName?: string;
          targetName?: string;
          targetAc?: number;
          hit?: boolean;
          damage?: number;
          targetHpCurrent?: number;
          targetHpMax?: number;
          targetDefeated?: boolean;
        }
      | undefined;
    const rollsText = Array.isArray(roll.rolls) ? roll.rolls.join(", ") : "";
    const modText =
      typeof roll.modifier === "number" ? formatModifier(roll.modifier) : "";

    return (
      <article className="pb-4 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-on-secondary-container inline-flex items-center gap-1.5">
            <Dices className="h-3 w-3 text-primary" aria-hidden="true" />
            {label}
          </span>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {time}
          </span>
        </div>

        <div className="px-3 py-2.5 rounded-[2px] bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-[13px] text-on-surface tabular-nums">
            <span className="text-on-surface-variant">
              {roll.formula ?? "1d20"}
            </span>
            {rollsText && (
              <span className="text-on-surface-variant"> ([{rollsText}])</span>
            )}
            {modText && (
              <span className="text-on-surface-variant">{modText}</span>
            )}
            <span> = </span>
            <span
              className={`font-semibold ${
                roll.isCriticalSuccess
                  ? "text-primary"
                  : roll.isCriticalFailure
                    ? "text-error"
                    : "text-on-surface"
              }`}
            >
              {roll.total ?? "—"}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {roll.isCriticalSuccess && (
              <Badge variant="default">ACERTO CRÍTICO • 20 NATURAL</Badge>
            )}
            {roll.isCriticalFailure && (
              <Badge variant="destructive">FALHA CRÍTICA • 1 NATURAL</Badge>
            )}
            {resolution && (
              <Badge variant={resolution.success ? "secondary" : "destructive"}>
                {resolution.success ? "SUCESSO" : "FALHA"}
              </Badge>
            )}
            {attack && (
              <Badge variant={attack.hit ? "secondary" : "destructive"}>
                {attack.hit ? `ACERTO • ${attack.damage ?? 0} DANO` : "ERROU"}
              </Badge>
            )}
          </div>
        </div>

        {attack && (
          <p className="text-xs text-on-surface-variant">
            <strong className="text-on-surface font-medium">
              {attack.weaponName ?? "Ataque"}
            </strong>{" "}
            contra {attack.targetName} (CA {attack.targetAc})
            {attack.hit
              ? attack.targetDefeated
                ? " — Alvo derrotado!"
                : ` — HP do alvo: ${attack.targetHpCurrent}/${attack.targetHpMax}`
              : " — O golpe não atravessou a defesa."}
          </p>
        )}

        {resolution?.summary && (
          <p className="font-mono text-[11px] text-on-surface-variant">
            {resolution.summary}
          </p>
        )}
      </article>
    );
  }

  if (event.eventType === "ROLL_REQUESTED") {
    const reason =
      typeof payload.reason === "string"
        ? payload.reason
        : "Teste solicitado pela cena.";
    const dc = typeof payload.dc === "number" ? payload.dc : undefined;
    return (
      <article className="pb-4 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-primary inline-flex items-center gap-1.5">
            <Dices className="h-3 w-3" aria-hidden="true" />
            {label}
          </span>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {time}
          </span>
        </div>
        <div className="px-3 py-2 rounded-[2px] bg-primary-container/30 border border-primary/40 text-xs text-on-surface flex items-center justify-between gap-2">
          <span>{reason}</span>
          {dc !== undefined && <Badge variant="default">CD {dc}</Badge>}
        </div>
      </article>
    );
  }

  if (event.eventType === "COMBAT_STARTED") {
    const summary =
      typeof payload.summary === "string"
        ? payload.summary
        : "Um novo combate começou!";
    const initRolls = Array.isArray(payload.initiativeRolls)
      ? (payload.initiativeRolls as Array<{ name: string; total: number }>)
      : [];
    return (
      <article className="pb-4 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-error inline-flex items-center gap-1.5">
            <Swords className="h-3 w-3" aria-hidden="true" />
            {label}
          </span>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {time}
          </span>
        </div>
        <p className="font-narrative text-[15px] leading-6 text-on-surface">
          {summary}
        </p>
        {initRolls.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {initRolls.map((entry) => (
              <Badge key={entry.name} variant="outline">
                {entry.name}: Inic. {entry.total}
              </Badge>
            ))}
          </div>
        )}
      </article>
    );
  }

  if (event.eventType === "COMBAT_ENDED") {
    const isVictory = payload.outcome === "VICTORY";
    const summary =
      typeof payload.summary === "string"
        ? payload.summary
        : "O combate foi encerrado.";
    return (
      <article className="pb-4 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-primary inline-flex items-center gap-1.5">
            <Trophy className="h-3 w-3" aria-hidden="true" />
            {label}
          </span>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {time}
          </span>
        </div>
        <div className="px-3 py-2.5 rounded-[2px] bg-surface-container border border-primary/50 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface">
          <span>{summary}</span>
          <Badge variant={isVictory ? "default" : "destructive"}>
            {isVictory ? "VITÓRIA" : "DERROTA"}
          </Badge>
        </div>
      </article>
    );
  }

  if (event.eventType === "MAP_MOVED") {
    const destination =
      typeof payload.label === "string"
        ? `Viajou para ${payload.label}`
        : typeof payload.name === "string"
          ? `Entrou na zona ${payload.name}`
          : typeof payload.x === "number" && typeof payload.y === "number"
            ? `Moveu-se no mapa de combate para a casa (${payload.x}, ${payload.y})`
            : "Posição do grupo atualizada";

    return (
      <article className="pb-4 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-on-secondary-container inline-flex items-center gap-1.5">
            <Compass className="h-3 w-3" aria-hidden="true" />
            {label}
          </span>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {time}
          </span>
        </div>
        <div className="px-3 py-2 rounded-[2px] bg-surface-container-low border border-outline-variant text-xs text-on-surface flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0" />
          <span>{destination}</span>
        </div>
      </article>
    );
  }

  // STATE_MUTATED & other deterministic engine logs
  const action = typeof payload.action === "string" ? payload.action : "";
  let message = "Progresso da aventura atualizado.";
  let Icon = Sparkles;

  if (action === "EQUIP_ITEM") {
    Icon = Shield;
    const rawId = typeof payload.itemId === "string" ? payload.itemId : "item";
    const itemName = itemNamesById[rawId] ?? rawId;
    const equipped = payload.equipped === true;
    const ac =
      typeof payload.armorClass === "number"
        ? ` • CA atualizada para ${payload.armorClass}`
        : "";
    message = `${equipped ? "Equipou" : "Desequipou"} ${itemName}${ac}`;
  } else if (action === "SHORT_REST") {
    Icon = Sun;
    const healed =
      typeof payload.healedAmount === "number" ? payload.healedAmount : 0;
    const dice = typeof payload.diceSpent === "number" ? payload.diceSpent : 0;
    message = `Descanso Curto concluído • Recuperou ${healed} HP (${dice} Dado(s) de Vida gasto(s))`;
  } else if (action === "LONG_REST") {
    Icon = Moon;
    const hp = typeof payload.hpCurrent === "number" ? payload.hpCurrent : "máx.";
    message = `Descanso Longo concluído • HP restaurado para ${hp}, espaços de magia e Dados de Vida recuperados`;
  } else if (action === "LEVEL_UP") {
    Icon = ArrowUpCircle;
    const newLevel =
      typeof payload.newLevel === "number" ? payload.newLevel : "?";
    const hpMax = typeof payload.hpMax === "number" ? payload.hpMax : "?";
    message = `Subiu para o Nível ${newLevel}! Vida máxima agora é ${hpMax} HP`;
  } else if (action === "END_TURN") {
    const round = typeof payload.round === "number" ? payload.round : 1;
    message = `Turno encerrado • Rodada ${round} em andamento`;
  } else if (
    action === "ENEMY_TURN" &&
    typeof payload.summary === "string"
  ) {
    Icon = Swords;
    message = payload.summary;
  } else if (
    action === "RESOLVE_CHOICE" &&
    typeof payload.chosenOption === "string"
  ) {
    message = `Escolha registrada: "${payload.chosenOption}"`;
  }

  return (
    <article className="pb-4 border-b border-outline-variant/60 last:border-b-0 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant inline-flex items-center gap-1.5">
          <Icon className="h-3 w-3 text-primary" aria-hidden="true" />
          {label}
        </span>
        <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
          {time}
        </span>
      </div>
      <div className="px-3 py-2 rounded-[2px] bg-surface-container-low border border-outline-variant font-mono text-xs text-on-surface tabular-nums">
        {message}
      </div>
    </article>
  );
}
