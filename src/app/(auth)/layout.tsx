import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { obterUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await obterUsuario()) redirect("/");

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Painel de marca */}
      <aside className="relative hidden overflow-hidden border-r border-line lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(50rem_30rem_at_20%_0%,rgba(133,147,255,0.35),transparent_60%),radial-gradient(40rem_30rem_at_100%_100%,rgba(61,220,151,0.12),transparent_60%)]" />
        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-[#a3adff] to-[#6371f0] text-sm font-extrabold text-[#0a0f2a]">
              R$
            </span>
            <span className="text-base font-bold tracking-tight">Controle de Empréstimos</span>
          </div>

          <div>
            <h2 className="max-w-md text-5xl font-extrabold leading-[1.05] tracking-tight">
              Cada real emprestado, no lugar certo.
            </h2>
            <p className="mt-5 max-w-sm text-base leading-relaxed text-muted">
              Contratos, vencimentos, multas e renovações em um só painel. Seus dados ficam na sua conta e só você enxerga.
            </p>

            {/* Amostra de extrato */}
            <div className="mt-10 max-w-md space-y-2.5" aria-hidden="true">
              {[
                ["Contrato quitado", "+ R$ 1.400,00", "text-positive"],
                ["Renovação registrada", "+ R$ 600,00", "text-accent"],
                ["Vence hoje", "R$ 2.100,00", "text-[#ffc857]"],
              ].map(([t, v, c]) => (
                <div key={t} className="flex items-center justify-between rounded-2xl border border-line bg-panel/60 px-4 py-3 backdrop-blur">
                  <span className="text-sm font-medium text-muted">{t}</span>
                  <span className={`tnum text-sm font-bold ${c}`}>{v}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-faint">Senhas protegidas com hash scrypt. Nunca guardamos a senha em texto.</p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
