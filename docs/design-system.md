# Temple of Dreams — Design System & Tokens Visuais

Especificação visual oficial extraída e sincronizada com os protótipos validados no Stitch AI em [`docs/stitch_temple_of_dreams_interface_design/`](stitch_temple_of_dreams_interface_design/temple_of_dreams_design_system.md).

## 1. Visão Geral & Restrições Visuais

**Temple of Dreams** une a solenidade arquitetônica de templos de pedra escura e latão envelhecido com a precisão funcional de ferramentas como Linear e Obsidian, privilegiando leitura longa sem fadiga, clareza tática em combate e separação rigorosa entre a prosa literária do Mestre IA e os cálculos determinísticos do motor D&D 2024.

- **NÃO** usar roxo, violeta, lilás, magenta ou gradientes neon.
- **NÃO** usar texturas pesadas de pergaminho, bordas medievais ornamentadas, sombras pesadas ou glassmorphism (`backdrop-blur`).
- **USAR** superfícies tonais em pedra escura quente (`#0F0E0D` → `#2A2622`), texto principal em marfim suave (`#EAE3D5`), destaques em latão fosco (`#C9973E`) e suporte arcano/positivo em verdigris (`#2E7D6B`).

---

## 2. Paleta de Cores (Dark Mode Quente)

| Token | Hex | Papel na Interface |
| :--- | :--- | :--- |
| `surface` (`--background`) | `#0F0E0D` | Fundo base do palco narrativo e canvas principal (Nível 0). |
| `surface-container-low` (`--card`) | `#171513` | Colunas laterais (Ficha e Combate), cabeçalho e rodapé (Nível 1). |
| `surface-container` (`--popover`) | `#201D1A` | Cards internos, itens de iniciativa e blocos de log (Nível 2). |
| `surface-container-high` (`--muted`) | `#2A2622` | Estados de hover, pills selecionadas e botões terciários ativos (Nível 3). |
| `on-surface` (`--foreground`) | `#EAE3D5` | Texto principal e prosa narrativa em marfim suave. |
| `on-surface-variant` (`--muted-foreground`) | `#9A9286` | Labels secundárias, subtítulos e metadados. |
| `outline` | `#685D4D` | Bordas enfatizadas e divisores de destaque. |
| `outline-variant` (`--border`) | `#382F22` | Bordas estruturais finas (`1px solid`) entre painéis e cards. |
| `primary` | `#C9973E` | Ouro envelhecido / Latão fosco — CTAs principais, turno ativo, card de rolagem pendente e `Nat 20`. |
| `on-primary` | `#0F0E0D` | Texto de alto contraste sobre `primary`. |
| `primary-container` / `on-primary-container` | `#281900` / `#FFDEAC` | Superfície e texto de badges/destaques dourados. |
| `secondary` | `#2E7D6B` | Verdigris — ações secundárias, magia, recuperação e conexão ativa (`OK`). |
| `secondary-container` / `on-secondary-container` | `#00382D` / `#A4F2DB` | Superfície e texto de badges de sucesso, conexão online e vantagens de cena. |
| `error` / `error-container` / `on-error-container` | `#B83B3B` / `#410005` / `#FFDAD7` | Dano, HP crítico, falha crítica (`Nat 1`) e falhas de conexão. |
| `warning` / `warning-container` / `on-warning-container` | `#D47A2A` / `#4E2600` / `#FFDCC4` | Condições ativas (ex.: *Envenenado*) e relógios de ameaça. |
| `mana` / `mana-container` / `on-mana-container` | `#4B749F` / `#003257` / `#D0E4FF` | Espaços de magia e recursos arcanos. |

---

## 3. Tipografia (4 Famílias — Direção Arquitetônica & Editorial)

1. **`Forum` (`font-headline`):** Serifa de inspiração romana/arquitetônica mais sutil e autoral que fontes genéricas de fantasia; usada em títulos de campanha, cabeçalhos de templo e nomes de capítulos.
2. **`Spectral` (`font-narrative`):** Serifa contemporânea com cortes angulares e excelente contraste no dark mode; usada na prosa literária do Mestre IA (suporte completo a itálicos para vozes e ênfases).
3. **`IBM Plex Sans` (`font-body`, `font-title`, `font-label`):** Precisão técnica e editorial para fichas, menus, abas e botões (`11px` a `16px`).
4. **`IBM Plex Mono` (`font-mono` com `tabular-nums`):** Fórmulas de dados (`2d20kh1 + 5`), `CA`, `CD`, `HP`, latência e logs determinísticos.

---

## 4. Formas, Hierarquia & Disciplina Anti-Card-itis

- **Superfícies & Filetes no lugar de Cards:** painéis estruturais (cabeçalho, barra lateral, diário narrativo) são separados por **mudança tonal** (`#0F0E0D` vs `#171513`) e **linhas finas de `1px`** (`outline-variant`), sem caixas flutuantes aninhadas.
- **Narração sem "balões de chat":** a prosa em `Spectral` flui direto sobre `surface` (`#0F0E0D`), separada por respiro tipográfico e filetes sutis.
- **Cards reservados para ação:** bordas fechadas e destaque em latão (`primary`) ficam restritos a blocos interativos ou críticos (ex.: *Pending Roll* e seleção de campanhas).
- **Raios de borda secos e arquitetônicos:** `0px` em painéis estruturais; `2px` (`sm`) em badges técnicos, tags e inputs; `4px` (`DEFAULT` / `md`) em botões e cards de ação; `6px` (`lg`) no máximo para containers maiores (evitar `rounded-full` em excesso).
- **Layout da Mesa (1280px+):** Barra superior `52px` + 3 colunas assimétricas (`280px` Ficha | `minmax(540px, 1fr)` Palco Central | `300px` Combate/Cena/Lorebook).
- **Transições:** `120ms ease-out` para mudanças de estado/hover; `200ms cubic-bezier(0.2, 0, 0, 1)` para entrada de superfícies e logs.

---

## 5. Telas de Referência no Stitch (`docs/stitch_temple_of_dreams_interface_design/`)

- **Folha de Tokens & Style Guide:** `temple_of_dreams_folha_de_tokens_style_guide/code.html`
- **Home / Landing:** `temple_of_dreams_home/code.html`
- **Login:** `temple_of_dreams_login/code.html`
- **Hub de Campanhas & Blueprints:** `temple_of_dreams_hub_de_campanhas_blueprints/code.html`
- **Criador de Ficha D&D 2024:** `temple_of_dreams_criador_de_ficha_d_d_2024/code.html`
- **Mesa de Jogo (Split View):** `temple_of_dreams_mesa_de_jogo/code.html`
