"use client";

import Link from "next/link";
import { fmtBRL, fmtData } from "@/lib/finance";
import type { ContratoVM } from "@/lib/tipos";
import { StatusTag, Vazio } from "@/components/ui";

function Celula({ rotulo, valor, cor = "" }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="px-3 py-2">
      <p className="rotulo text-[10px]">{rotulo}</p>
      <p className={`tnum mt-0.5 font-mono text-[13px] ${cor}`}>{valor}</p>
    </div>
  );
}

export function ContratosTabela({
  contratos,
  vazioTitulo = "Nenhum contrato encontrado",
  vazioSub,
}: {
  contratos: ContratoVM[];
  vazioTitulo?: string;
  vazioSub?: string;
}) {
  if (!contratos.length) return <Vazio titulo={vazioTitulo} sub={vazioSub} />;

  const corSaldo = (c: ContratoVM) =>
    c.status === "QUITADO" ? "text-positive" : c.saldoCents > 0 ? "text-ink" : "text-positive";

  return (
    <>
      {/* Computador */}
      <div className="hidden overflow-x-auto cartao xl:block">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line bg-panel2">
              {["Cliente", "Capital", "Juros", "Total", "Vencimento", "Atraso", "Recebido", "Saldo", "Situação"].map(
                (h, i) => (
                  <th
                    key={h}
                    className={`rotulo px-3 py-2.5 ${i === 0 || h === "Situação" ? "text-left" : "text-right"}`}
                  >
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {contratos.map((c) => (
              <tr
                key={c.id}
                className="border-b border-line/70 transition-colors duration-100 last:border-b-0 hover:bg-panel2"
              >
                <td className="px-3 py-2.5">
                  <Link href={`/contratos/${c.id}`} className="block">
                    <span className="font-medium hover:text-accent">{c.clienteNome}</span>
                    <span className="tnum ml-2 font-mono text-[11px] text-faint">#{c.id}</span>
                    {c.qtdRenovacoes > 0 ? (
                      <span className="ml-2 text-[11px] text-info">renov. ×{c.qtdRenovacoes}</span>
                    ) : null}
                  </Link>
                </td>
                <td className="tnum px-3 py-2.5 text-right font-mono">{fmtBRL(c.capitalCents)}</td>
                <td className="tnum px-3 py-2.5 text-right font-mono text-muted">
                  {fmtBRL(c.jurosCents)}
                </td>
                <td className="tnum px-3 py-2.5 text-right font-mono">{fmtBRL(c.totalCents)}</td>
                <td className="tnum px-3 py-2.5 text-right font-mono text-muted">
                  {fmtData(c.vencimentoAtual)}
                </td>
                <td
                  className={`tnum px-3 py-2.5 text-right font-mono ${
                    c.diasAtraso > 0 ? "text-negative" : "text-faint"
                  }`}
                >
                  {c.diasAtraso > 0 ? (
                    <>
                      <span>{c.diasAtraso} d</span>
                      <span className="block text-[11px]">{fmtBRL(c.multaCents)}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="tnum px-3 py-2.5 text-right font-mono text-positive">
                  {fmtBRL(c.recebidoCents)}
                </td>
                <td className={`tnum px-3 py-2.5 text-right font-mono ${corSaldo(c)}`}>
                  {fmtBRL(c.saldoCents)}
                </td>
                <td className="px-3 py-2.5">
                  <StatusTag status={c.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular / tablet */}
      <div className="flex flex-col gap-2 xl:hidden">
        {contratos.map((c) => (
          <Link
            key={c.id}
            href={`/contratos/${c.id}`}
            className="block cartao px-3 py-3 transition-colors hover:border-line2"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{c.clienteNome}</p>
                <p className="tnum font-mono text-[11px] text-faint">
                  #{c.id} · vence {fmtData(c.vencimentoAtual)}
                  {c.qtdRenovacoes > 0 ? ` · renov. ×${c.qtdRenovacoes}` : ""}
                </p>
              </div>
              <StatusTag status={c.status} />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-y-1 border-t border-line pt-2">
              <Celula rotulo="Capital" valor={fmtBRL(c.capitalCents)} />
              <Celula rotulo="Total" valor={fmtBRL(c.totalCents)} />
              <Celula rotulo="Saldo" valor={fmtBRL(c.saldoCents)} cor={corSaldo(c)} />
              <Celula rotulo="Juros" valor={fmtBRL(c.jurosCents)} cor="text-muted" />
              <Celula rotulo="Recebido" valor={fmtBRL(c.recebidoCents)} cor="text-positive" />
              <Celula
                rotulo="Atraso"
                valor={
                  c.diasAtraso > 0 ? `${c.diasAtraso} dia(s) · ${fmtBRL(c.multaCents)}` : "—"
                }
                cor={c.diasAtraso > 0 ? "text-negative" : "text-faint"}
              />
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
