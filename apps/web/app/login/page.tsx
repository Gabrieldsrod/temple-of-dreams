"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, UserPlus } from "lucide-react";
import { loginUser, registerUser } from "@/lib/api";
import { saveAuthSession } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response =
        mode === "register"
          ? await registerUser({ email, displayName, password })
          : await loginUser({ email, password });

      saveAuthSession(response.accessToken, response.user);
      router.push("/campaigns");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao autenticar no servidor.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="border-b border-outline-variant bg-surface-container-low">
        <div className="max-w-5xl mx-auto px-6 h-[52px] flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs text-on-surface-variant hover:text-on-surface transition-colors duration-120"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voltar ao Início</span>
          </Link>
          <span className="font-headline text-base tracking-[0.4px] text-on-surface">
            Temple of Dreams
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Badge variant="default" className="w-fit">
              ACESSO AO SANTUÁRIO
            </Badge>
            <h1 className="font-headline text-2xl tracking-[0.4px] text-on-surface">
              {mode === "login"
                ? "Retome sua crônica solo"
                : "Crie sua conta de aventureiro"}
            </h1>
            <p className="font-narrative text-[15px] leading-6 text-on-surface-variant">
              Suas fichas, mapas revelados e diário de campanha ficam salvos
              automaticamente a cada turno.
            </p>
          </div>

          <Card className="overflow-hidden">
            <div className="grid grid-cols-2 border-b border-outline-variant bg-surface-container-low">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`py-2.5 text-xs font-label font-semibold transition-colors duration-120 cursor-pointer border-b-2 ${
                  mode === "login"
                    ? "border-primary text-primary bg-surface-container"
                    : "border-transparent text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`py-2.5 text-xs font-label font-semibold transition-colors duration-120 cursor-pointer border-b-2 ${
                  mode === "register"
                    ? "border-primary text-primary bg-surface-container"
                    : "border-transparent text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Criar Conta
              </button>
            </div>

            <CardHeader className="pb-2">
              <CardTitle className="text-sm">
                {mode === "login" ? "Credenciais de acesso" : "Novo cadastro"}
              </CardTitle>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {mode === "register" && (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-on-surface-variant">
                      Nome de exibição
                    </span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ex.: Aldric"
                      className="h-9 px-3 rounded-[2px] bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
                    />
                  </label>
                )}

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-on-surface-variant">
                    E-mail
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    className="h-9 px-3 rounded-[2px] bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-on-surface-variant">
                    Senha {mode === "register" && "(mínimo 8 caracteres)"}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={mode === "register" ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-9 px-3 rounded-[2px] bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
                  />
                </label>

                {error && (
                  <div className="p-2.5 rounded-[2px] bg-error-container border border-error/40 text-xs text-on-error-container">
                    {error}
                  </div>
                )}

                <Button type="submit" disabled={submitting} className="w-full">
                  {mode === "login" ? (
                    <>
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>{submitting ? "Entrando..." : "Entrar"}</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {submitting ? "Criando conta..." : "Criar Conta"}
                      </span>
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
