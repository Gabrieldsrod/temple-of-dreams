---
name: "Temple of Dreams — Design System"
description: "Dark fantasy arquitetônico e editorial para RPG de mesa solo com Mestre IA e motor determinístico D&D 2024."
---

## Overview

**Temple of Dreams** une a solenidade arquitetônica de templos de pedra escura e latão envelhecido com a precisão funcional de ferramentas modernas como Linear e Obsidian. A interface privilegia leitura longa sem fadiga, clareza tática em combate e separação rigorosa entre a voz literária do Mestre e os cálculos determinísticos do motor de regras (D&D 2024).

**Personalidade:** Editorial, tática, arquitetônica e austera.
**Público-alvo:** Jogadores de RPG de mesa solo que buscam imersão narrativa aliada à transparência mecânica.
**Restrições Visuais Obrigatórias (Do's & Don'ts):**
- **NÃO** usar roxo, violeta, lilás, magenta ou gradientes neon.
- **NÃO** usar texturas pesadas de pergaminho, bordas medievais ornamentadas ou glassmorphism (`backdrop-blur`).
- **USAR** superfícies em pedra escura quente, texto principal em marfim suave (`#EAE3D5`), destaques em latão fosco (`#C9973E`) e suporte arcano em verdigris (`#2E7D6B`).

## Colors

A paleta é construída exclusivamente para **Dark Mode Quente**, partindo da obsidiana (`#0F0E0D`) até elevações em pedra escura (`#171513`, `#201D1A`) separadas por bordas sutis em bronze translúcido.

- **Primária (Santuário / Ação Principal):** Ouro envelhecido / Latão fosco (`#C9973E`) para CTAs principais, turno ativo, acertos críticos (Nat 20) e assinatura do Mestre.
- **Secundária (Arcano / Suporte):** Verde-petróleo profundo / Verdigris (`#2E7D6B`) para ações secundárias, magia, recuperação e estados positivos.
- **Semânticas de RPG:** Carmesim fechado (`#B83B3B`) para dano, HP crítico e falha crítica; Âmbar queimado (`#D47A2A`) para condições e relógios de ameaça; Azul-ardósia (`#4B749F`) para espaços de magia.

```yaml
colors:
  primary: "#C9973E"
  on-primary: "#0F0E0D"
  primary-container: "#281900"
  on-primary-container: "#FFDEAC"
  secondary: "#2E7D6B"
  on-secondary: "#FFFFFF"
  secondary-container: "#00382D"
  on-secondary-container: "#A4F2DB"
  surface: "#0F0E0D"
  surface-container-low: "#171513"
  surface-container: "#201D1A"
  surface-container-high: "#2A2622"
  on-surface: "#EAE3D5"
  on-surface-variant: "#9A9286"
  outline: "#685D4D"
  outline-variant: "#382F22"
  error: "#B83B3B"
  on-error: "#FFFFFF"
  error-container: "#410005"
  on-error-container: "#FFDAD7"
  warning: "#D47A2A"
  on-warning: "#0F0E0D"
  warning-container: "#4E2600"
  on-warning-container: "#FFDCC4"
  mana: "#4B749F"
  on-mana: "#FFFFFF"
  mana-container: "#003257"
  on-mana-container: "#D0E4FF"
```

## Typography

A hierarquia tipográfica separa claramente os três planos do jogo:
1. **Cinzel** (`headline`): Títulos de campanha, cabeçalhos de templo e nomes de capítulos.
2. **Newsreader** (`narrative`): Texto corrido da narração do Mestre, desenhado para leitura prolongada com conforto editorial.
3. **Plus Jakarta Sans** (`body`, `title`, `label`): Interface funcional, fichas, menus, abas e botões.
4. **JetBrains Mono** (`mono`): Fórmulas de dados (`2d20kh1 + 5`), CA, CD, HP e logs determinísticos do motor de regras, sempre com `tabular-nums`.

```yaml
typography:
  headline-lg:
    fontFamily: "Cinzel"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: 0.5px
  headline-md:
    fontFamily: "Cinzel"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0.4px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  narrative-lg:
    fontFamily: "Newsreader"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  narrative-md:
    fontFamily: "Newsreader"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-lg:
    fontFamily: "JetBrains Mono"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.2px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

A tela principal adota uma **arquitetura de 3 colunas assimétricas** em desktop (`1280px+`), inspirada em ferramentas de produtividade como Linear e Obsidian:
- **Barra Superior Compacta (`52px`):** Identidade mínima, campanha ativa, estado de salvamento, badge `D&D 2024` e controles de sessão.
- **Coluna Esquerda (`280px`):** Ficha rápida do personagem, atributos, abas de perícias/magias/inventário e companheiros.
- **Coluna Central (`1fr` / `minmax(540px, 1fr)`):** Palco narrativo com largura de leitura confortável (`max-w-prose`), card de rolagem pendente e barra de ação fixa na base.
- **Coluna Direita (`300px`):** Contexto tático com abas (`Combate`, `Cena`, `Lorebook`), ordem de iniciativa, tags de cena clicáveis e relógios de ameaça.

Em telas menores (`< 1024px`), as colunas laterais colapsam para gavetas ou abas superiores, mantendo o palco narrativo como foco único. Ritmo estrito em múltiplos de `4px` / `8px`.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

A hierarquia espacial é construída por **camadas tonais e bordas finas de bronze** (`1px solid`), sem sombras pesadas ou desfoque de vidro (`backdrop-blur`):
- **Nível 0 (`surface` `#0F0E0D`):** Fundo do palco narrativo e canvas base.
- **Nível 1 (`surface-container-low` `#171513`):** Colunas laterais (Ficha e Combate) e barra superior.
- **Nível 2 (`surface-container` `#201D1A`):** Cards internos, mensagens do jogador, itens de iniciativa e blocos de log.
- **Nível 3 (`surface-container-high` `#2A2622`):** Estados de hover, pills selecionadas e botões secundários em repouso.
- **Destaque de Latão:** Borda `1px` em `primary` (`#C9973E`) reservada exclusivamente para o Card de Rolagem Pendente, turno ativo na iniciativa e foco de entrada.

## Shapes

Cantos discretos e arquitetônicos entre `6px` e `10px`, compatíveis diretamente com Tailwind CSS e `shadcn/ui`:
- Botões, inputs, badges retangulares e logs técnicos: `6px` (`sm`).
- Cards, painéis de ficha e blocos de rolagem pendente: `8px` (`DEFAULT`) a `10px` (`md`).
- Pills de condição, tags de cena e marcadores de magia: `9999px` (`full`).

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Movimento contido, preciso e determinístico. Nada pulsa ou flutua sem causa mecânica. Transições de estado ocorrem em `120ms` (`ease-out`) para cliques, hover em tags de cena e troca de abas; surgimento de novos logs ou cards de rolagem usa `200ms` com desaceleração suave.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Idioma:** Português do Brasil (PT-BR).
- **Tom de Voz:** Evocativo e preciso na narração do Mestre; direto, técnico e transparente nos logs do motor de regras e controles da interface.
- **Capitalização:** Sentence case em botões, labels e badges; Title Case apenas em nomes próprios, magias e títulos de cena.
- **Ações:** Verbos claros e imediatos (`Rolar Dados`, `Atacar`, `Usar Magia`, `Descanso`, `Enviar Ação`).
- **Números:** Sempre em `JetBrains Mono` com `tabular-nums` (`1d20 + 5`, `CA 16`, `CD 13`, `2/4`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
