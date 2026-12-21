"use client";

import { useRecurso } from "@/components/ui";
import { FileText, Download, RefreshCw, ShieldCheck } from "lucide-react";

type Arquivo = { id: number; tipo: string; nomeOriginal: string; mimeType: string; tamanho: number };
type Cadastro = {
  id: number; nome: string; telefone: string; cep: string; logradouro: string; numero: string;
  complemento: string | null; bairro: string; cidade: string; uf: string;
  familiar1Nome: string; familiar1Telefone: string; familiar1Parentesco: string | null;
  familiar2Nome: string; familiar2Telefone: string; familiar2Parentesco: string | null;
  status: string; criadoEm: string; arquivos: Arquivo[];
};

function tamanho(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function endereco(c: Cadastro) {
  return [c.logradouro, c.numero, c.complemento, c.bairro, c.cidade, c.uf, c.cep].filter(Boolean).join(", ");
}
const ROTULOS: Record<string, string> = {
  comprovante: "Comprovante de residência", rg_frente: "RG — frente", rg_verso: "RG — verso",
  foto_casa: "Foto da frente da casa", selfie_identidade: "Foto segurando o RG",
};

export default function CadastrosPage() {
  const { dados, erro, carregando, recarregar } = useRecurso<{ cadastros: Cadastro[] }>("/api/cadastros");
  const lista = dados?.cadastros ?? [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Cadastros recebidos</h1>
          <p className="mt-1 text-sm text-muted">Dados enviados pelo formulário público, visíveis somente nesta conta.</p>
        </div>
        <button onClick={recarregar} className="inline-flex items-center gap-2 rounded-xl border border-line2 bg-panel2 px-3 py-2 text-sm font-semibold text-muted hover:text-ink"><RefreshCw size={14}/> Atualizar</button>
      </header>

      <div className="flex items-start gap-3 rounded-xl border border-positive/20 bg-positive/5 p-3 text-xs leading-relaxed text-muted">
        <ShieldCheck size={17} className="mt-0.5 shrink-0 text-positive"/>
        <p>Documentos armazenados em bucket privado. Os links de acesso são temporários e exigem sua sessão administrativa.</p>
      </div>

      {erro ? <p role="alert" className="rounded-xl border border-negative/40 bg-negative/10 p-3 text-sm text-[#ff9aa8]">{erro}</p> : null}
      {carregando && !dados ? <p className="py-6 text-sm text-faint">Carregando cadastros…</p> : null}
      {dados && lista.length === 0 ? <div className="cartao px-4 py-12 text-center"><p className="font-semibold">Nenhum cadastro recebido</p><p className="mt-1 text-xs text-faint">Quando alguém preencher o link público, o cadastro aparecerá aqui.</p></div> : null}

      <div className="space-y-4">
        {lista.map((c) => (
          <article key={c.id} className="cartao p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
              <div><h2 className="text-lg font-bold">{c.nome}</h2><p className="mt-0.5 text-xs text-muted">{c.telefone} · Cadastro #{c.id}</p><p className="mt-1 text-[11px] text-faint">{new Date(c.criadoEm).toLocaleString("pt-BR")}</p></div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${c.status === "RECEBIDO" ? "bg-positive/10 text-positive" : "bg-accent/10 text-accent"}`}>{c.status === "RECEBIDO" ? "Documentos recebidos" : "Pendente"}</span>
            </div>
            <div className="grid gap-4 py-4 sm:grid-cols-2">
              <div><p className="rotulo">Endereço</p><p className="mt-1 text-sm leading-relaxed">{endereco(c)}</p></div>
              <div className="space-y-2">
                <p className="rotulo">Contatos familiares</p>
                <p className="text-sm">{c.familiar1Nome} · {c.familiar1Telefone}{c.familiar1Parentesco ? ` · ${c.familiar1Parentesco}` : ""}</p>
                <p className="text-sm">{c.familiar2Nome} · {c.familiar2Telefone}{c.familiar2Parentesco ? ` · ${c.familiar2Parentesco}` : ""}</p>
              </div>
            </div>
            <div className="border-t border-line pt-3">
              <p className="mb-2 rotulo">Documentos e fotografias</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {c.arquivos.map((a) => (
                  <a key={a.id} href={`/api/cadastros/${c.id}/arquivos/${a.id}`} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-panel2 px-3 py-2.5 text-xs transition-colors hover:border-accent/50">
                    <FileText size={16} className="shrink-0 text-accent"/>
                    <span className="min-w-0 flex-1"><strong className="block">{ROTULOS[a.tipo] ?? a.tipo}</strong><span className="block truncate text-faint">{a.nomeOriginal} · {tamanho(a.tamanho)}</span></span>
                    <Download size={14} className="shrink-0 text-muted"/>
                  </a>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
