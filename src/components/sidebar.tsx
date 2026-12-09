"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, FileText, Gauge, LogOut, Upload, Users, Wallet } from "lucide-react";
import { api, fmtBRLFallback } from "@/lib/ui-helpers";

const ITENS = [
  { href: "/", rotulo: "Painel", Icone: Gauge },
  { href: "/contratos", rotulo: "Contratos", Icone: FileText },
  { href: "/clientes", rotulo: "Clientes", Icone: Users },
  { href: "/pagamentos", rotulo: "Pagamentos", Icone: Wallet },
  { href: "/relatorio", rotulo: "Relatório", Icone: CalendarDays },
  { href: "/importar", rotulo: "Importar", Icone: Upload },
];

export interface UsuarioInfo {
  nome: string;
  email: string;
}

function Marca() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#a3adff] to-[#6371f0] text-sm font-extrabold text-[#0a0f2a] shadow-[0_8px_24px_-8px_rgba(133,147,255,0.8)]">
        R$
      </span>
      <span className="text-[15px] font-bold leading-tight tracking-tight">
        Controle de
        <br />
        Empréstimos
      </span>
    </div>
  );
}

function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

function useSair() {
  const router = useRouter();
  return async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  };
}

export function Sidebar({ usuario }: { usuario: UsuarioInfo }) {
  const pathname = usePathname();
  const sair = useSair();

  return (
    <>
      {/* Barra lateral: computador */}
      <aside className="fixed inset-y-3 left-3 z-40 hidden w-60 flex-col rounded-3xl border border-line bg-panel/80 p-4 shadow-2xl backdrop-blur-xl lg:flex">
        <div className="px-1 pb-5 pt-1">
          <Marca />
        </div>

        <nav className="flex flex-col gap-1">
          {ITENS.map(({ href, rotulo, Icone }) => {
            const ativo = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={ativo ? "page" : undefined}
                className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  ativo ? "bg-accent/15 text-ink" : "text-muted hover:bg-panel2 hover:text-ink"
                }`}
              >
                {ativo ? <span className="absolute -left-4 top-2 bottom-2 w-1 rounded-r-full bg-accent" /> : null}
                <Icone size={17} strokeWidth={2} className={ativo ? "text-accent" : "text-faint group-hover:text-muted"} />
                {rotulo}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3">
          <SaldoRodape />
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-bg/40 p-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/20 text-xs font-bold text-accent">
              {iniciais(usuario.nome)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{usuario.nome}</p>
              <p className="truncate text-[11px] text-faint">{usuario.email}</p>
            </div>
            <button
              onClick={sair}
              aria-label="Sair da conta"
              title="Sair"
              className="rounded-lg p-2 text-faint transition-colors hover:bg-negative/10 hover:text-negative"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Topo: celular */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-bg/80 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Marca />
        <button
          onClick={sair}
          aria-label="Sair da conta"
          className="flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-xs font-semibold text-muted transition-colors hover:text-negative"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-accent/20 text-[10px] font-bold text-accent">
            {iniciais(usuario.nome)}
          </span>
          Sair
        </button>
      </header>

      {/* Barra inferior: celular */}
      <nav className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-6 rounded-2xl border border-line bg-panel/90 p-1.5 shadow-2xl backdrop-blur-xl lg:hidden">
        {ITENS.map(({ href, rotulo, Icone }) => {
          const ativo = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={ativo ? "page" : undefined}
              className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold transition-colors ${
                ativo ? "bg-accent/15 text-accent" : "text-faint"
              }`}
            >
              <Icone size={18} strokeWidth={2} />
              <span className="truncate">{rotulo}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function SaldoRodape() {
  const [saldo, setSaldo] = useState<number | null>(null);

  useEffect(() => {
    let vivo = true;
    const carregar = () =>
      api<{ resumo: { saldoAbertoCents: number } }>("/api/dashboard")
        .then((d: { resumo: { saldoAbertoCents: number } }) => vivo && setSaldo(d.resumo.saldoAbertoCents))
        .catch(() => {});
    carregar();
    const t = setInterval(carregar, 60000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div className="rounded-2xl border border-accent/25 bg-gradient-to-br from-accent/15 to-transparent px-4 py-3.5">
      <p className="rotulo">Saldo em aberto</p>
      <p className="tnum mt-1 text-xl font-bold text-ink">{saldo === null ? "—" : fmtBRLFallback(saldo)}</p>
    </div>
  );
}
