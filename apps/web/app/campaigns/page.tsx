"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, LogOut, Play, Plus, ScrollText, Shield } from "lucide-react";
import {
  createCampaign,
  fetchBlueprints,
  fetchCampaigns,
  type BlueprintRecord,
  type CampaignRecord,
} from "@/lib/api";
import { clearAuthSession, getStoredToken, getStoredUser } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const TURN_PHASE_LABELS: Record<string, string> = {
  FREE_PLAY: "Exploração Livre",
  AWAITING_ROLL: "Aguardando Rolagem",
  COMBAT_ACTIVE: "Em Combate",
  AI_GENERATING: "Mestre Narrando",
};

const RULESET_LABELS: Record<string, string> = {
  "dnd-2024": "D&D 2024",
};

export default function CampaignsHubPage() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [blueprints, setBlueprints] = useState<BlueprintRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    const token = getStoredToken();
    const user = getStoredUser();
    if (!token) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    void Promise.all([fetchCampaigns(), fetchBlueprints()])
      .then(([campaignList, blueprintList]) => {
        if (!cancelled) {
          setUserName(user?.displayName ?? null);
          setCampaigns(campaignList);
          setBlueprints(blueprintList);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar suas campanhas e aventuras.",
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleStartFromBlueprint(bp: BlueprintRecord) {
    setCreatingId(bp.id);
    setError(null);

    try {
      const created = await createCampaign({
        title: bp.title,
        rulesetId: bp.rulesetId,
        blueprintId: bp.id,
      });
      router.push(`/campaigns/${created.campaign.id}/characters/new`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao criar campanha.",
      );
      setCreatingId(null);
    }
  }

  function handleLogout() {
    clearAuthSession();
    router.push("/login");
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="border-b border-outline-variant bg-surface-container-low">
        <div className="max-w-6xl mx-auto px-6 h-[52px] flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="font-headline text-lg tracking-[0.4px] text-on-surface">
              Temple of Dreams
            </span>
            <Badge variant="default">CAMPANHAS</Badge>
          </Link>

          <div className="flex items-center gap-3">
            {userName && (
              <span className="text-xs text-on-surface-variant">
                Aventureiro:{" "}
                <strong className="text-on-surface font-medium">
                  {userName}
                </strong>
              </span>
            )}
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sair</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 flex flex-col gap-10">
        {error && (
          <div className="p-3 rounded-[2px] bg-error-container border border-error/40 text-xs text-on-error-container">
            {error}
          </div>
        )}

        {/* Campanhas Ativas */}
        <section className="flex flex-col gap-4">
          <div className="flex items-end justify-between border-b border-outline-variant pb-3">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-primary">
                Crônicas Salvas
              </span>
              <h1 className="font-headline text-2xl tracking-[0.4px] text-on-surface">
                Suas Campanhas
              </h1>
            </div>
            <span className="font-mono text-xs text-on-surface-variant tabular-nums">
              {campaigns.length} ativa(s)
            </span>
          </div>

          {loading ? (
            <p className="text-sm text-on-surface-variant">
              Carregando crônicas...
            </p>
          ) : campaigns.length === 0 ? (
            <div className="p-6 border border-outline-variant bg-surface-container-low text-sm text-on-surface-variant">
              Você ainda não iniciou nenhuma campanha. Escolha uma aventura
              pronta abaixo para começar sua jornada.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {campaigns.map((campaign) => (
                <Card
                  key={campaign.id}
                  className="p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="default">
                        {RULESET_LABELS[campaign.rulesetId] ??
                          campaign.rulesetId.toUpperCase()}
                      </Badge>
                    </div>
                    <h2 className="font-headline text-lg text-on-surface">
                      {campaign.title}
                    </h2>
                    <p className="font-narrative text-sm text-on-surface-variant line-clamp-2">
                      {campaign.sceneState?.description ??
                        "Campanha em andamento."}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
                    <Badge variant="secondary">
                      {TURN_PHASE_LABELS[campaign.turnPhase] ??
                        campaign.turnPhase}
                    </Badge>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/campaigns/${campaign.id}/characters/new`}
                      >
                        <Button variant="outline" size="sm">
                          <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Nova Ficha</span>
                        </Button>
                      </Link>
                      <Link href={`/campaigns/${campaign.id}`}>
                        <Button size="sm">
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Abrir Mesa</span>
                        </Button>
                      </Link>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Blueprints Oficiais */}
        <section className="flex flex-col gap-4">
          <div className="flex items-end justify-between border-b border-outline-variant pb-3">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-on-secondary-container">
                Aventuras Prontas
              </span>
              <h2 className="font-headline text-2xl tracking-[0.4px] text-on-surface">
                Iniciar Nova Expedição
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {blueprints.map((bp) => (
              <Card
                key={bp.id}
                className="overflow-hidden flex flex-col border-outline-variant hover:border-primary/50 transition-colors duration-120"
              >
                <div className="relative aspect-[16/9] bg-surface-container-low border-b border-outline-variant overflow-hidden">
                  <Image
                    src="/maps/costa-cinzenta-region.jpg"
                    alt={`Mapa ilustrado de ${bp.title}`}
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <Badge variant="default">OFICIAL • D&amp;D 2024</Badge>
                    <Badge variant="secondary">NÍVEIS 1–3</Badge>
                  </div>
                </div>

                <div className="p-5 flex flex-col gap-4 flex-1 justify-between">
                  <div className="flex flex-col gap-2">
                    <h3 className="font-headline text-xl text-on-surface">
                      {bp.title}
                    </h3>
                    <p className="font-narrative text-[15px] leading-6 text-on-surface-variant">
                      {bp.premise}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
                    <div className="flex items-center gap-3 text-xs text-on-surface-variant">
                      <span className="inline-flex items-center gap-1">
                        <Compass className="h-3.5 w-3.5 text-primary" />
                        Mapa Regional + Combate
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ScrollText className="h-3.5 w-3.5 text-on-secondary-container" />
                        Progresso Salvo
                      </span>
                    </div>

                    <Button
                      onClick={() => void handleStartFromBlueprint(bp)}
                      disabled={creatingId === bp.id}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {creatingId === bp.id
                          ? "Preparando..."
                          : "Iniciar Campanha"}
                      </span>
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
