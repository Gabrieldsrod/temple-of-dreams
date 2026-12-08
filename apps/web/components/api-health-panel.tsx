"use client";

import { useCallback, useEffect, useState } from "react";
import type { HealthResponse } from "@temple-of-dreams/shared";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Server,
} from "lucide-react";
import { fetchApiHealth, getApiBaseUrl } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ConnectionState =
  | { kind: "loading" }
  | { kind: "connected"; data: HealthResponse; latencyMs: number }
  | { kind: "error"; message: string };

export function ApiHealthPanel() {
  const [state, setState] = useState<ConnectionState>({ kind: "loading" });

  const runHealthQuery = useCallback(async (): Promise<ConnectionState> => {
    const startedAt = performance.now();

    try {
      const data = await fetchApiHealth();
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      return { kind: "connected", data, latencyMs };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível conectar ao backend.";
      return { kind: "error", message };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void runHealthQuery().then((nextState) => {
      if (!cancelled) {
        setState(nextState);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [runHealthQuery]);

  const handleRefresh = useCallback(async () => {
    setState({ kind: "loading" });
    const nextState = await runHealthQuery();
    setState(nextState);
  }, [runHealthQuery]);

  const endpoint = `${getApiBaseUrl()}/health`;
  const isConnected = state.kind === "connected";
  const isLoading = state.kind === "loading";

  return (
    <Card
      id="status-api"
      className="rounded-md bg-surface-container-low border-outline-variant overflow-hidden flex flex-col"
    >
      <CardHeader className="bg-surface-container border-b border-outline-variant flex-row items-start justify-between gap-4 space-y-0">
        <div className="flex flex-col gap-1">
          <span className="font-label text-[11px] font-medium uppercase tracking-wider text-primary">
            Telemetria do Santuário • GET /health
          </span>
          <CardTitle className="font-headline text-lg tracking-[0.4px]">
            Estado do Motor &amp; Banco de Dados
          </CardTitle>
          <CardDescription className="text-xs">
            Validação em tempo real via contrato Zod compartilhado.
          </CardDescription>
        </div>

        {isLoading ? (
          <Badge variant="default" role="status">
            <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
            <span>VERIFICANDO</span>
          </Badge>
        ) : isConnected ? (
          <Badge
            variant="secondary"
            role="status"
            className="font-mono font-semibold"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>BACKEND CONECTADO • OK</span>
          </Badge>
        ) : (
          <Badge
            variant="destructive"
            role="status"
            className="font-mono font-semibold"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>OFFLINE</span>
          </Badge>
        )}
      </CardHeader>

      <CardContent className="p-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-sm bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Server
                className="h-4 w-4 text-primary shrink-0"
                aria-hidden="true"
              />
              <div className="flex flex-col">
                <span className="text-[11px] text-on-surface-variant">
                  Serviço NestJS
                </span>
                <span className="font-mono text-[13px] font-medium text-on-surface tabular-nums">
                  {isConnected ? state.data.service.toUpperCase() : "API"}
                </span>
              </div>
            </div>
            <span
              className={`font-mono text-[11px] px-2 py-0.5 rounded-sm border tabular-nums ${
                isConnected
                  ? "bg-secondary-container border-secondary/40 text-on-secondary-container"
                  : isLoading
                    ? "bg-surface-container-high border-outline-variant text-on-surface-variant"
                    : "bg-error-container border-error/40 text-on-error-container"
              }`}
            >
              {isConnected ? "OK" : isLoading ? "..." : "ERRO"}
            </span>
          </div>

          <div className="p-3 rounded-sm bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Database
                className="h-4 w-4 text-on-secondary-container shrink-0"
                aria-hidden="true"
              />
              <div className="flex flex-col">
                <span className="text-[11px] text-on-surface-variant">
                  PostgreSQL 16 + pgvector
                </span>
                <span className="font-mono text-[13px] font-medium text-on-surface tabular-nums">
                  {isConnected
                    ? (state.data.database ?? "up").toUpperCase()
                    : "—"}
                </span>
              </div>
            </div>
            <span
              className={`font-mono text-[11px] px-2 py-0.5 rounded-sm border tabular-nums ${
                isConnected && state.data.database === "up"
                  ? "bg-secondary-container border-secondary/40 text-on-secondary-container"
                  : "bg-surface-container-high border-outline-variant text-on-surface-variant"
              }`}
            >
              {isConnected && state.data.database === "up" ? "UP" : "—"}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-sm bg-surface border border-outline-variant flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Endpoint &amp; Resposta
            </span>
            {isConnected && (
              <span className="font-mono text-[11px] text-primary tabular-nums">
                {state.latencyMs} ms
              </span>
            )}
          </div>

          <p className="font-mono text-xs text-on-surface truncate tabular-nums">
            GET {endpoint}
          </p>

          {isConnected ? (
            <p className="font-mono text-[11px] text-on-secondary-container tabular-nums">
              status=&quot;{state.data.status}&quot; • db=&quot;
              {state.data.database ?? "up"}&quot; •{" "}
              {new Date(state.data.timestamp).toLocaleTimeString("pt-BR")}
            </p>
          ) : state.kind === "error" ? (
            <p className="font-mono text-[11px] text-on-error-container">
              Falha na conexão: {state.message}
            </p>
          ) : (
            <p className="font-mono text-[11px] text-on-surface-variant">
              Consultando backend NestJS...
            </p>
          )}
        </div>
      </CardContent>

      <CardFooter className="bg-surface-container justify-between gap-3">
        <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
          @temple-of-dreams/shared • Zod
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleRefresh()}
          disabled={isLoading}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Verificar conexão</span>
        </Button>
      </CardFooter>
    </Card>
  );
}
