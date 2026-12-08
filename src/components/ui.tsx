"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { X } from "lucide-react";
import { fmtBRL, type StatusContrato } from "@/lib/finance";

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */

type Aviso = { id: number; texto: string; tipo: "ok" | "erro" };
const ToastCtx = createContext<{ avisar: (texto: string, tipo?: "ok" | "erro") => void }>({
  avisar: () => {},
});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  const avisar = useCallback((texto: string, tipo: "ok" | "erro" = "ok") => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 4200);
  }, []);

  return (
    <ToastCtx.Provider value={{ avisar }}>
      {children}
      <div className="pointer-events-none fixed bottom-20 right-3 z-50 flex w-[min(26rem,calc(100vw-1.5rem))] flex-col gap-2 sm:bottom-4">
        {avisos.map((a) => (
          <div
            key={a.id}
            role="status"
            className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur ${
              a.tipo === "erro"
                ? "border-negative/40 bg-[#2a1220]/95 text-[#ff9aa8]"
                : "border-positive/40 bg-[#0e2326]/95 text-positive"
            }`}
          >
            {a.texto}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Botões e campos                                                     */
/* ------------------------------------------------------------------ */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger" | "outline";
  carregando?: boolean;
};

export function Btn({ variant = "outline", carregando, className = "", children, disabled, ...rest }: BtnProps) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
  const variants: Record<string, string> = {
    primary: "bg-gradient-to-b from-[#9aa6ff] to-[#6f7df5] text-[#0a0f2a] shadow-[0_8px_24px_-8px_rgba(133,147,255,0.7)] hover:brightness-110",
    outline: "border border-line2 bg-panel2 text-ink hover:border-accent/50 hover:bg-[#1b2242]",
    ghost: "text-muted hover:text-ink hover:bg-panel2",
    danger: "border border-negative/40 bg-negative/10 text-[#ff9aa8] hover:bg-negative/20",
  };
  return (
    <button
      {...rest}
      disabled={disabled || carregando}
      className={`${base} ${variants[variant]} ${className}`}
    >
      {carregando ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  erro,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  erro?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="rotulo mb-1.5 block">{label}</span>
      {children}
      {erro ? (
        <span className="mt-1 block text-xs text-negative">{erro}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-faint">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={`campo ${className}`} />;
}

export function Select({ className = "", children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={`campo appearance-none ${className}`}>
      {children}
    </select>
  );
}

export function Textarea({ className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={`campo min-h-20 resize-y ${className}`} />;
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

export function Modal({
  open,
  onClose,
  titulo,
  children,
  larga,
}: {
  open: boolean;
  onClose: () => void;
  titulo: string;
  children: ReactNode;
  larga?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-[#04060f]/75 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-line2 bg-panel shadow-2xl sm:rounded-3xl ${
          larga ? "sm:max-w-3xl" : "sm:max-w-lg"
        }`}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold tracking-tight">{titulo}</h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-panel2 hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Apresentação                                                        */
/* ------------------------------------------------------------------ */

const CORES_STATUS: Record<StatusContrato, string> = {
  ATRASADO: "var(--st-atrasado)",
  HOJE: "var(--st-hoje)",
  RENOVADO: "var(--st-renovado)",
  "EM ABERTO": "var(--st-aberto)",
  ATIVO: "var(--st-ativo)",
  QUITADO: "var(--st-quitado)",
};

export function StatusTag({ status, minusc }: { status: StatusContrato; minusc?: boolean }) {
  const cor = CORES_STATUS[status];
  const texto = status.charAt(0) + status.slice(1).toLowerCase();
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ color: cor, background: `color-mix(in srgb, ${cor} 14%, transparent)` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: cor }} />
      {minusc ? status.toLowerCase() : texto}
    </span>
  );
}

export function Valor({
  cents,
  className = "",
  sinal,
}: {
  cents: number;
  className?: string;
  sinal?: "positivo" | "negativo" | "neutro";
}) {
  let cor = "";
  if (sinal === "positivo") cor = "text-positive";
  if (sinal === "negativo") cor = "text-negative";
  return <span className={`tnum font-mono ${cor} ${className}`}>{fmtBRL(cents)}</span>;
}

export function Vazio({ titulo, sub }: { titulo: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line2 bg-panel/40 px-4 py-14 text-center">
      <p className="text-sm font-semibold text-muted">{titulo}</p>
      {sub ? <p className="max-w-sm text-xs text-faint">{sub}</p> : null}
    </div>
  );
}

export function Carga({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="flex items-center gap-2 px-1 py-6 text-sm text-faint">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line2 border-t-accent" />
      {texto}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Aviso de erro de rede / sessão                                      */
/* ------------------------------------------------------------------ */

export function ErroCaixa({ erro, recarregar }: { erro: string; recarregar?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-negative/40 bg-negative/10 px-3 py-2.5 text-sm text-[#ff9aa8]">
      <span>{erro}</span>
      {recarregar ? (
        <Btn variant="danger" onClick={recarregar}>
          Tentar de novo
        </Btn>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Utilitários de cliente                                              */
/* ------------------------------------------------------------------ */

export { api } from "@/lib/ui-helpers";
import { api as apiCliente } from "@/lib/ui-helpers";

export function useRecurso<T>(caminho: string, deps: unknown[] = []) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [versao, setVersao] = useState(0);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    apiCliente<T>(caminho)
      .then((d) => {
        if (!vivo) return;
        setDados(d);
        setErro("");
      })
      .catch((e: Error) => {
        if (!vivo) return;
        setErro(e.message);
      })
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caminho, versao, ...deps]);

  return { dados, erro, carregando, recarregar, setDados };
}

export function useModal() {
  const [aberto, setAberto] = useState(false);
  return useMemo(
    () => ({ aberto, abrir: () => setAberto(true), fechar: () => setAberto(false) }),
    [aberto],
  );
}
