"use client";

import { Dices, MessageSquare, Moon, Sparkles, Sun } from "lucide-react";

export interface SlashCommandItem {
  id: string;
  command: string;
  syntax: string;
  description: string;
  insertText: string;
  executeImmediately?: boolean;
  aliases?: string[];
  icon: "dice" | "modal" | "short-rest" | "long-rest" | "ooc";
}

export const SLASH_COMMANDS: readonly SlashCommandItem[] = [
  {
    id: "roll",
    command: "/r",
    syntax: "/r 1d20+5",
    description: "Rola qualquer dado 3D (ex.: 1d20+5, 2d20kh1, 1d100)",
    insertText: "/r ",
    aliases: ["/roll", "/rolar"],
    icon: "dice",
  },
  {
    id: "dice-modal",
    command: "/dados",
    syntax: "/dados",
    description: "Abre a janela para escolher dados, quantidade e modificador",
    insertText: "/dados",
    executeImmediately: true,
    icon: "modal",
  },
  {
    id: "short-rest",
    command: "/descanso curto",
    syntax: "/descanso curto",
    description: "Realiza um Descanso Curto e recupera fôlego",
    insertText: "/descanso curto",
    executeImmediately: true,
    icon: "short-rest",
  },
  {
    id: "long-rest",
    command: "/descanso longo",
    syntax: "/descanso longo",
    description: "Realiza um Descanso Longo e restaura HP e recursos",
    insertText: "/descanso longo",
    executeImmediately: true,
    icon: "long-rest",
  },
  {
    id: "ooc",
    command: "/ooc",
    syntax: "/ooc sua mensagem",
    description: "Envia uma observação fora do personagem",
    insertText: "/ooc ",
    aliases: ["/fora"],
    icon: "ooc",
  },
] as const;

export function filterSlashCommands(input: string): SlashCommandItem[] {
  if (!input.startsWith("/")) return [];
  const query = input.toLowerCase();

  // If user already typed an argument after a command that takes args (e.g. "/r 1d20"),
  // hide the menu so Enter submits normally.
  if (
    /^\/(?:r|roll|rolar|ooc|fora)\s+\S/i.test(query)
  ) {
    return [];
  }

  const trimmed = query.trimEnd();
  return SLASH_COMMANDS.filter((item) => {
    if (item.command.startsWith(trimmed)) return true;
    return (item.aliases ?? []).some((alias) => alias.startsWith(trimmed));
  });
}

function CommandIcon({ kind }: { kind: SlashCommandItem["icon"] }) {
  switch (kind) {
    case "dice":
      return <Dices className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />;
    case "modal":
      return <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />;
    case "short-rest":
      return <Sun className="h-3.5 w-3.5 text-on-secondary-container shrink-0" aria-hidden="true" />;
    case "long-rest":
      return <Moon className="h-3.5 w-3.5 text-on-secondary-container shrink-0" aria-hidden="true" />;
    case "ooc":
      return <MessageSquare className="h-3.5 w-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />;
  }
}

interface SlashCommandMenuProps {
  items: SlashCommandItem[];
  selectedIndex: number;
  onSelect: (item: SlashCommandItem) => void;
  onHover: (index: number) => void;
}

export function SlashCommandMenu({
  items,
  selectedIndex,
  onSelect,
  onHover,
}: SlashCommandMenuProps) {
  if (items.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label="Comandos disponíveis"
      className="absolute bottom-full left-0 right-0 mb-2 z-30 bg-surface-container border border-outline-variant rounded-[4px] overflow-hidden"
    >
      <div className="px-3 py-1.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
          Comandos disponíveis
        </span>
        <span className="hidden sm:inline font-mono text-[10px] text-on-surface-variant">
          ↑↓ navegar • Enter selecionar • Esc fechar
        </span>
      </div>

      <ul className="divide-y divide-outline-variant/50 max-h-60 overflow-y-auto">
        {items.map((item, idx) => {
          const active = idx === selectedIndex;
          return (
            <li key={item.id} role="option" aria-selected={active}>
              <button
                type="button"
                onMouseDown={(e) => {
                  // Prevent input blur before click registers
                  e.preventDefault();
                  onSelect(item);
                }}
                onMouseEnter={() => onHover(idx)}
                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  active
                    ? "bg-primary-container/60 text-on-surface"
                    : "hover:bg-surface-container-high text-on-surface"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CommandIcon kind={item.icon} />
                  <div className="flex flex-col min-w-0">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {item.syntax}
                    </span>
                    <span className="text-xs text-on-surface-variant truncate">
                      {item.description}
                    </span>
                  </div>
                </div>
                {item.executeImmediately && (
                  <span className="font-mono text-[10px] text-on-secondary-container shrink-0">
                    Ação rápida
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
