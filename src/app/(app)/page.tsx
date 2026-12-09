"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Btn, Carga, ErroCaixa, useRecurso, useToast } from "@/components/ui";
import { ContratosTabela } from "@/components/tabela-contratos";
import { fmtBRL, fmtData, hojeISO } from "@/lib/finance";
import { contarPainel, filtrarPainel, FILTROS_PAINEL, type FiltroPainel } from "@/lib/ordenacao-painel";
import type { ContratoVM, ResumoDashboard } from "@/lib/tipos";

interface Dados {
  resumo: ResumoDashboard;
  atencao: ContratoVM[];
  contratos?: ContratoVM[];
  hoje: string;
}

function Metrica({
  rotulo,
  valor,
  cor = "text-ink",
  nota,
}: {
  rotulo: string;
  valor: string;
  cor?: string;
  nota?: string;
}) {
  return (
    <div className="bg-panel px-4 py-4 sm:px-5 sm:py-5">
      <p className="rotulo">{rotulo}</p>
      <p className={`tnum mt-2 text-xl font-bold leading-none sm:text-2xl ${cor}`}>{valor}</p>
      {nota ? <p className="mt-2 text-xs text-faint">{nota}</p> : null}
    </div>
  );
}

/** Destaque do painel: quanto já voltou, quanto falta e quanto é multa. */
function Destaque({ r }: { r: ResumoDashboard }) {
  const multa = Math.max(0, r.multaAtrasoCents);
  const falta = Math.max(0, r.saldoAbertoCents - multa);
  const recebido = Math.max(0, r.totalRecebidoCents);
  const total = recebido + falta + multa || 1;
  const pct = (v: number) => `${((v / total) * 100).toFixed(2)}%`;
  return (
    <section className="cartao relative p-6 sm:p-8">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
      <div className="relative">
        <p className="rotulo">Saldo em aberto</p>
        <p className="tnum mt-2 text-4xl font-extrabold tracking-tight sm:text-6xl">{fmtBRL(r.saldoAbertoCents)}</p>
        <p className="mt-2 text-sm text-muted">
          a receber em {r.qtdAtivos} contrato(s), com multa de atraso incluída
        </p>

        <div className="mt-7 flex h-3 w-full overflow-hidden rounded-full bg-bg/60" role="img" aria-label="Proporção entre recebido, a receber e multa">
          <span className="bg-positive" style={{ width: pct(recebido) }} />
          <span className="bg-accent" style={{ width: pct(falta) }} />
          <span className="bg-negative" style={{ width: pct(multa) }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-muted">
          <span className="inline-flex items-center gap-2">
            <i className="h-2 w-2 rounded-full bg-positive" /> Recebido <b className="tnum text-ink">{fmtBRL(recebido)}</b>
          </span>
          <span className="inline-flex items-center gap-2">
            <i className="h-2 w-2 rounded-full bg-accent" /> A receber <b className="tnum text-ink">{fmtBRL(falta)}</b>
          </span>
          <span className="inline-flex items-center gap-2">
            <i className="h-2 w-2 rounded-full bg-negative" /> Multa <b className="tnum text-ink">{fmtBRL(multa)}</b>
          </span>
        </div>
      </div>
    </section>
  );
}

export default function PainelPage() {
  const { dados, erro, carregando, recarregar } = useRecurso<Dados>("/api/dashboard?lista=1");
  const { avisar } = useToast();

  const r = dados?.resumo;
  const [filtro, setFiltro] = useState<FiltroPainel>("TODOS");
  const todos = useMemo(() => dados?.contratos ?? [], [dados]);
  const contagem = useMemo(() => contarPainel(todos), [todos]);
  const visiveis = useMemo(() => filtrarPainel(todos, filtro), [todos, filtro]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Painel</h1>
          <p className="mt-1.5 text-sm text-muted">
            {dados?.hoje ? fmtData(dados.hoje) : fmtData(hojeISO())} ·{" "}
            {r ? `${r.qtdAtivos} contrato(s) em aberto` : ""}
          </p>
        </div>
        <Btn
          onClick={() => {
            recarregar();
            avisar("Painel atualizado.");
          }}
          carregando={carregando}
        >
          <RefreshCw size={14} /> Atualizar
        </Btn>
      </header>

      {erro ? <ErroCaixa erro={erro} recarregar={recarregar} /> : null}
      {carregando && !dados ? <Carga /> : null}

      {r ? <Destaque r={r} /> : null}

      {r ? (
        <section className="cartao grid gap-px bg-line grid-cols-2 md:grid-cols-3">
          <Metrica rotulo="Capital emprestado" valor={fmtBRL(r.capitalEmprestadoCents)} nota="contratos em aberto" />
          <Metrica rotulo="Total recebido" valor={fmtBRL(r.totalRecebidoCents)} cor="text-positive" nota="todos os pagamentos" />
          <Metrica rotulo="Juros contratados" valor={fmtBRL(r.jurosContratadosCents)} nota="juros de 1ª vez sobre o capital" />
          <Metrica
            rotulo="Contratos atrasados"
            valor={String(r.qtdAtrasados)}
            cor={r.qtdAtrasados > 0 ? "text-negative" : "text-positive"}
            nota={`multa acumulada ${fmtBRL(r.multaAtrasoCents)}`}
          />
          <Metrica
            rotulo="Vencimentos de hoje"
            valor={String(r.qtdVencemHoje)}
            cor={r.qtdVencemHoje > 0 ? "text-accent" : "text-ink"}
            nota="vencem hoje"
          />
          <Metrica
            rotulo="Contratos quitados"
            valor={String(r.qtdQuitados)}
            cor="text-positive"
            nota={`${r.qtdElegiveisRenovacao} elegível(is) p/ renovação`}
          />
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight">Contratos</h2>
          <p className="text-xs text-faint">Ordem: vencem hoje, atrasados, renovados e, por último, quitados</p>
        </div>

        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar contratos por situação">
          {FILTROS_PAINEL.map((f) => {
            const ativo = filtro === f.valor;
            return (
              <button
                key={f.valor}
                onClick={() => setFiltro(f.valor)}
                aria-pressed={ativo}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  ativo
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line2 bg-panel2 text-muted hover:border-accent/50 hover:text-ink"
                }`}
              >
                {f.rotulo}
                <span className={`tnum rounded-full px-1.5 text-xs ${ativo ? "bg-accent/25" : "bg-line"}`}>
                  {contagem[f.valor]}
                </span>
              </button>
            );
          })}
        </div>

        {dados && (filtro === "TODOS" || filtro === "ATRASADO" || filtro === "HOJE") && contagem.ATRASADO + contagem.HOJE > 0 ? (
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2.5 text-xs text-[#c9d0ff]">
            <span>
              Renovação permitida quando o pagamento é ≥ aos juros contratados e ≤ ao total em
              débito (total + multa de atraso − o que já foi recebido).
            </span>
            <Link href="/contratos" className="underline decoration-dotted hover:text-accent">
              Ver todos os contratos
            </Link>
          </div>
        ) : null}

        {dados ? (
          <ContratosTabela
            contratos={visiveis}
            vazioTitulo={filtro === "TODOS" ? "Nenhum contrato cadastrado" : "Nenhum contrato nesta situação"}
            vazioSub={filtro === "TODOS" ? "Crie o primeiro contrato na aba Contratos." : "Escolha outro filtro para ver os demais."}
          />
        ) : null}
      </section>

    </div>
  );
}
