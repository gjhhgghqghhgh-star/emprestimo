"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Btn, Carga, ErroCaixa, useRecurso, Vazio } from "@/components/ui";
import { fmtBRL, fmtData, hojeISO } from "@/lib/finance";
import type { RelatorioMensal } from "@/lib/tipos";

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function nomeMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

function deslocar(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

const TIPO: Record<string, string> = { PAGAMENTO: "Pagamento", RENOVACAO: "Renovação", QUITACAO: "Quitação" };

function Metrica({ rotulo, valor, nota, cor = "text-ink" }: { rotulo: string; valor: string; nota?: string; cor?: string }) {
  return (
    <div className="bg-panel px-4 py-4 sm:px-5 sm:py-5">
      <p className="rotulo">{rotulo}</p>
      <p className={`tnum mt-2 text-xl font-bold leading-none sm:text-2xl ${cor}`}>{valor}</p>
      {nota ? <p className="mt-2 text-xs text-faint">{nota}</p> : null}
    </div>
  );
}

function Titulo({ children, nota }: { children: string; nota?: string }) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-bold tracking-tight">{children}</h2>
      {nota ? <p className="text-xs text-faint">{nota}</p> : null}
    </div>
  );
}

function baixarCsv(r: RelatorioMensal) {
  const linhas = [
    ["Data", "Cliente", "Contrato", "Tipo", "Valor (R$)", "Observação"],
    ...r.pagamentos.map((p) => [
      fmtData(p.data),
      p.clienteNome,
      String(p.contratoId),
      TIPO[p.tipo] ?? p.tipo,
      (p.valorCents / 100).toFixed(2).replace(".", ","),
      p.observacao ?? "",
    ]),
  ];
  const csv = linhas.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `relatorio-${r.mes}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function RelatorioPage() {
  const atual = hojeISO().slice(0, 7);
  const [mes, setMes] = useState(atual);
  const { dados: r, erro, carregando, recarregar } = useRecurso<RelatorioMensal>(`/api/relatorio?mes=${mes}`);

  const maxDia = useMemo(() => Math.max(1, ...(r?.porDia.map((d) => d.valorCents) ?? [1])), [r]);
  const variacao =
    r && r.recebido.mesAnteriorCents > 0
      ? ((r.recebido.totalCents - r.recebido.mesAnteriorCents) / r.recebido.mesAnteriorCents) * 100
      : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Relatório mensal</h1>
          <p className="mt-1.5 text-sm capitalize text-muted">{nomeMes(mes)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-line2 bg-panel2">
            <button
              onClick={() => setMes(deslocar(mes, -1))}
              aria-label="Mês anterior"
              className="rounded-l-xl p-2.5 text-muted transition-colors hover:bg-panel hover:text-ink"
            >
              <ChevronLeft size={16} />
            </button>
            <input
              type="month"
              value={mes}
              onChange={(e) => e.target.value && setMes(e.target.value)}
              aria-label="Escolher mês"
              className="bg-transparent px-2 py-2 text-sm font-semibold outline-none [color-scheme:dark]"
            />
            <button
              onClick={() => setMes(deslocar(mes, 1))}
              aria-label="Próximo mês"
              className="rounded-r-xl p-2.5 text-muted transition-colors hover:bg-panel hover:text-ink"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          {mes !== atual ? (
            <Btn onClick={() => setMes(atual)}>Mês atual</Btn>
          ) : null}
          <Btn onClick={() => r && baixarCsv(r)} disabled={!r || !r.pagamentos.length}>
            <Download size={14} /> Baixar CSV
          </Btn>
        </div>
      </header>

      {erro ? <ErroCaixa erro={erro} recarregar={recarregar} /> : null}
      {carregando && !r ? <Carga /> : null}

      {r ? (
        <>
          <section className="cartao relative p-6 sm:p-8">
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-positive/15 blur-3xl" />
            <div className="relative">
              <p className="rotulo">Recebido no mês</p>
              <p className="tnum mt-2 text-4xl font-extrabold tracking-tight text-positive sm:text-6xl">
                {fmtBRL(r.recebido.totalCents)}
              </p>
              <p className="mt-2 text-sm text-muted">
                {r.recebido.qtdPagamentos} pagamento(s)
                {variacao !== null
                  ? ` · ${variacao >= 0 ? "+" : ""}${variacao.toFixed(0)}% em relação ao mês anterior (${fmtBRL(r.recebido.mesAnteriorCents)})`
                  : ""}
              </p>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-muted">
                <span>Pagamentos <b className="tnum text-ink">{fmtBRL(r.recebido.pagamentosCents)}</b></span>
                <span>Renovações <b className="tnum text-ink">{fmtBRL(r.recebido.renovacoesCents)}</b></span>
                <span>Quitações <b className="tnum text-ink">{fmtBRL(r.recebido.quitacoesCents)}</b></span>
              </div>

              <div className="mt-7">
                <div className="flex h-28 items-end gap-[3px]" role="img" aria-label="Valor recebido por dia do mês">
                  {r.porDia.map((d) => (
                    <div key={d.dia} className="flex h-full flex-1 items-end" title={`Dia ${d.dia}: ${fmtBRL(d.valorCents)}`}>
                      <div
                        className={`w-full rounded-t ${d.valorCents ? "bg-positive" : "bg-line"}`}
                        style={{ height: d.valorCents ? `${Math.max(6, (d.valorCents / maxDia) * 100)}%` : "3px" }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-faint">
                  <span>1</span>
                  <span>{Math.ceil(r.porDia.length / 2)}</span>
                  <span>{r.porDia.length}</span>
                </div>
              </div>
            </div>
          </section>

          <section className="cartao grid gap-px bg-line grid-cols-2 md:grid-cols-3">
            <Metrica
              rotulo="Emprestado no mês"
              valor={fmtBRL(r.emprestado.capitalCents)}
              nota={`${r.emprestado.qtd} contrato(s) novo(s)`}
            />
            <Metrica rotulo="Juros contratados" valor={fmtBRL(r.emprestado.jurosCents)} nota="dos contratos novos" />
            <Metrica
              rotulo="Renovações"
              valor={String(r.renovacoes.qtd)}
              nota={`${fmtBRL(r.renovacoes.valorCents)} recebidos`}
              cor="text-accent"
            />
            <Metrica
              rotulo="Contratos quitados"
              valor={String(r.quitados.length)}
              nota="quitados no mês"
              cor="text-positive"
            />
            <Metrica
              rotulo="Vencem no mês"
              valor={String(r.vencimentos.qtd)}
              nota={`${fmtBRL(r.vencimentos.saldoCents)} a receber`}
            />
            <Metrica
              rotulo="Atrasados hoje"
              valor={String(r.situacaoHoje.qtdAtrasados)}
              nota={`multa acumulada ${fmtBRL(r.situacaoHoje.multaAtrasoCents)}`}
              cor={r.situacaoHoje.qtdAtrasados > 0 ? "text-negative" : "text-positive"}
            />
          </section>

          <section>
            <Titulo nota="Quanto cada cliente pagou neste mês">Recebido por cliente</Titulo>
            {r.porCliente.length ? (
              <div className="cartao divide-y divide-line/70">
                {r.porCliente.map((c) => (
                  <Link
                    key={c.clienteId}
                    href={`/clientes/${c.clienteId}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-panel2"
                  >
                    <span className="min-w-0 truncate font-semibold">{c.clienteNome}</span>
                    <span className="shrink-0 text-right">
                      <span className="tnum font-bold text-positive">{fmtBRL(c.valorCents)}</span>
                      <span className="ml-2 text-xs text-faint">{c.qtd} pagto.</span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <Vazio titulo="Nenhum pagamento neste mês" sub="Escolha outro mês ou registre pagamentos nos contratos." />
            )}
          </section>

          <section>
            <Titulo nota={`${r.pagamentos.length} lançamento(s)`}>Pagamentos do mês</Titulo>
            {r.pagamentos.length ? (
              <div className="cartao divide-y divide-line/70">
                {r.pagamentos.map((p) => (
                  <Link
                    key={p.id}
                    href={`/contratos/${p.contratoId}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-panel2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.clienteNome}</span>
                      <span className="text-xs text-faint">
                        {fmtData(p.data)} · {TIPO[p.tipo] ?? p.tipo} · contrato #{p.contratoId}
                      </span>
                    </span>
                    <span className="tnum shrink-0 font-bold">{fmtBRL(p.valorCents)}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <Vazio titulo="Nenhum pagamento neste mês" />
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section>
              <Titulo>Contratos novos</Titulo>
              {r.novosContratos.length ? (
                <div className="cartao divide-y divide-line/70">
                  {r.novosContratos.map((c) => (
                    <Link
                      key={c.id}
                      href={`/contratos/${c.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-panel2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{c.clienteNome}</span>
                        <span className="text-xs text-faint">
                          {fmtData(c.dataEmprestimo)} · {c.modalidade} · {c.taxa}%
                        </span>
                      </span>
                      <span className="tnum shrink-0 text-right">
                        <span className="block font-bold">{fmtBRL(c.capitalCents)}</span>
                        <span className="text-xs text-faint">juros {fmtBRL(c.jurosCents)}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <Vazio titulo="Nenhum contrato novo neste mês" />
              )}
            </section>

            <section>
              <Titulo>Contratos quitados</Titulo>
              {r.quitados.length ? (
                <div className="cartao divide-y divide-line/70">
                  {r.quitados.map((c) => (
                    <Link
                      key={c.id}
                      href={`/contratos/${c.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-panel2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{c.clienteNome}</span>
                        <span className="text-xs text-faint">quitado em {fmtData(c.quitadoEm)}</span>
                      </span>
                      <span className="tnum shrink-0 font-bold text-positive">{fmtBRL(c.totalCents)}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <Vazio titulo="Nenhum contrato quitado neste mês" />
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
