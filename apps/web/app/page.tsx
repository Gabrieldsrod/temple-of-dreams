import Link from "next/link";
import { BookOpen, Calculator, Clock, Dices } from "lucide-react";
import { ApiHealthPanel } from "@/components/api-health-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Navegação Superior */}
      <header className="border-b border-outline-variant bg-surface-container-low">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between gap-4">
          <a href="#" className="flex items-center gap-2 shrink-0">
            <div
              className="w-8 h-8 rounded-sm bg-surface-container border border-primary/50 flex items-center justify-center text-primary"
              aria-hidden="true"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 21h18" />
                <path d="M5 21V9l7-5 7 5v12" />
                <path d="M9 21v-6a3 3 0 0 1 6 0v6" />
              </svg>
            </div>
            <span className="font-headline text-lg font-semibold text-on-surface tracking-[0.4px] whitespace-nowrap">
              Temple of Dreams
            </span>
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-6"
          >
            <a
              href="#status-api"
              className="font-label text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors duration-120"
            >
              Status da API
            </a>
            <a
              href="#pilares"
              className="font-label text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors duration-120"
            >
              Motor de Regras
            </a>
            <a
              href="#como-funciona"
              className="font-label text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors duration-120"
            >
              Como Funciona
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link href="/login">
              <Button variant="outline" size="sm">
                Entrar
              </Button>
            </Link>
            <Link href="/campaigns">
              <Button size="default">Iniciar Campanha</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1">
        {/* Seção Hero + Painel de Conexão GET /health */}
        <section className="border-b border-outline-variant">
          <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] items-center gap-12">
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">D&amp;D 2024 • SOLO</Badge>
                <span className="font-label text-[11px] font-medium tracking-[0.3px] text-on-surface-variant">
                  Motor determinístico no navegador
                </span>
              </div>

              <div className="flex flex-col gap-3">
                <h1 className="font-headline text-2xl sm:text-[28px] sm:leading-[36px] font-semibold tracking-[0.5px] text-on-surface text-balance">
                  RPG de mesa solo com prosa literária e regras exatas.
                </h1>
                <p className="font-narrative text-[17px] leading-[28px] text-on-surface-variant max-w-prose text-pretty">
                  Explore templos submersos sob a condução de um Mestre IA
                  editorial, enquanto um motor determinístico resolve cada
                  rolagem, classe de armadura, espaço de magia e relógio de
                  ameaça sem improviso matemático.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a href="#como-funciona">
                  <Button>
                    <Dices className="h-4 w-4" aria-hidden="true" />
                    <span>Explorar Ciclo de Turno</span>
                  </Button>
                </a>
                <a href="#pilares">
                  <Button variant="outline">Conhecer os Pilares</Button>
                </a>
              </div>

              {/* Métricas / Garantias */}
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-outline-variant">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-base font-semibold text-primary tabular-nums">
                    100%
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    Rolagens auditáveis
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-base font-semibold text-on-surface tabular-nums">
                    D&amp;D 2024
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    Núcleo de regras
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-base font-semibold text-on-secondary-container tabular-nums">
                    Auto
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    Diário e estado salvos
                  </span>
                </div>
              </div>
            </div>

            {/* Painel Real Conectado ao GET /health da API */}
            <ApiHealthPanel />
          </div>
        </section>

        {/* Três Pilares */}
        <section
          id="pilares"
          className="border-b border-outline-variant bg-surface-container-low"
        >
          <div className="max-w-6xl mx-auto px-6 py-16 flex flex-col gap-6">
            <div className="flex flex-col gap-2 max-w-2xl">
              <span className="font-label text-[11px] font-medium text-primary uppercase tracking-wider">
                Arquitetura do Sistema
              </span>
              <h2 className="font-headline text-2xl font-semibold leading-8 tracking-[0.5px] text-on-surface">
                Separação rigorosa entre voz narrativa e motor de regras.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-outline-variant border border-outline-variant bg-surface">
              <article className="p-6 flex flex-col gap-3">
                <div className="w-9 h-9 rounded-[2px] bg-primary-container border border-primary/40 flex items-center justify-center text-primary">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Mestre IA Editorial
                </h3>
                <p className="text-sm leading-5 text-on-surface-variant text-pretty">
                  Prosa em marfim suave que descreve o ambiente, interpreta
                  consequências das tags da cena e sustenta o ritmo dramático
                  sem poluição visual.
                </p>
              </article>

              <article className="p-6 flex flex-col gap-3">
                <div className="w-9 h-9 rounded-[2px] bg-secondary-container border border-secondary/40 flex items-center justify-center text-on-secondary-container">
                  <Calculator className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Motor Determinístico
                </h3>
                <p className="text-sm leading-5 text-on-surface-variant text-pretty">
                  Toda jogada de ataque, teste de perícia, dano e gasto de
                  espaço de magia passa por código exato em D&amp;D 2024, com
                  log técnico transparente.
                </p>
              </article>

              <article className="p-6 flex flex-col gap-3">
                <div className="w-9 h-9 rounded-[2px] bg-warning-container border border-warning/40 flex items-center justify-center text-on-warning-container">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Combate &amp; Relógios
                </h3>
                <p className="text-sm leading-5 text-on-surface-variant text-pretty">
                  Ordem de iniciativa, condições ativas, elementos interativos
                  da cena e relógios de ameaça sempre visíveis ao lado do
                  diário.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Demonstração do Ciclo de Jogo */}
        <section id="como-funciona" className="border-b border-outline-variant">
          <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="flex flex-col gap-4">
              <span className="font-label text-[11px] font-medium text-primary uppercase tracking-wider">
                Ciclo de Turno
              </span>
              <h2 className="font-headline text-2xl font-semibold leading-8 tracking-[0.5px] text-on-surface text-balance">
                Você narra a intenção. O motor exige o teste exato.
              </h2>
              <p className="text-sm leading-5 text-on-surface-variant text-pretty">
                Quando sua ação envolve risco, o card de Rolagem Pendente surge
                em destaque de latão com a fórmula completa, vantagem por cena e
                classe de dificuldade. Um clique resolve o dado e devolve o
                controle à narrativa.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Badge variant="outline">Lustre Pendurado</Badge>
                <Badge variant="outline">Terreno Difícil</Badge>
                <Badge variant="warning">Envenenado</Badge>
              </div>
            </div>

            {/* Preview do Card de Rolagem Pendente (Destaque em Latão) */}
            <div className="flex flex-col gap-3">
              <Card className="p-4 rounded-md border-primary flex flex-col gap-3">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-title text-base font-semibold text-on-surface">
                      Teste de Atletismo — CD 13
                    </h3>
                    <Badge variant="secondary" className="w-fit text-xs">
                      Vantagem por cena • Corrente Frouxa
                    </Badge>
                  </div>
                  <span className="font-mono text-base font-semibold text-primary bg-primary-container px-3 py-1 rounded-sm border border-primary/40 tabular-nums">
                    2d20kh1 + 5
                  </span>
                </header>
                <p className="text-sm leading-5 text-on-surface-variant">
                  Salte sobre o vão alagado para alcançar a passarela elevada
                  antes que o arqueiro goblin dispare.
                </p>
                <footer className="flex items-center justify-end pt-2 border-t border-outline-variant">
                  <Button>
                    <Dices className="h-4 w-4" aria-hidden="true" />
                    <span>Rolar Dados</span>
                  </Button>
                </footer>
              </Card>

              <div className="p-3 rounded-sm bg-surface-container-low border border-outline-variant flex flex-col gap-1">
                <span className="font-mono text-[11px] font-medium text-on-secondary-container uppercase tracking-wider">
                  Motor D&amp;D 2024 • Log Determinístico
                </span>
                <p className="font-mono text-[13px] font-medium text-on-surface tabular-nums">
                  2d20kh1([14, 9]) + 5 ={" "}
                  <span className="text-primary">19</span> vs CD 13 • SUCESSO
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Rodapé */}
      <footer className="bg-surface-container-low">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-headline text-lg font-semibold text-on-surface">
              Temple of Dreams
            </span>
            <span className="text-on-surface-variant" aria-hidden="true">
              •
            </span>
            <span className="text-xs text-on-surface-variant">
              RPG Solo &amp; Motor Determinístico D&amp;D 2024
            </span>
          </div>
          <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
            M0 Foundation • SRD 5.2
          </span>
        </div>
      </footer>
    </div>
  );
}
