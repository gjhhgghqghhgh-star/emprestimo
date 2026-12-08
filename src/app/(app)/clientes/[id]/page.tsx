"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { Btn, Carga, ErroCaixa, Modal, useModal, useRecurso, useToast } from "@/components/ui";
import { ContratosTabela } from "@/components/tabela-contratos";
import { FormCliente } from "@/components/formularios";
import { api } from "@/lib/ui-helpers";
import { fmtBRL, fmtData } from "@/lib/finance";
import type { ContratoVM } from "@/lib/tipos";

interface ResumoCliente {
  saldoDevedorCents: number;
  emprestadoCents: number;
  recebidoCents: number;
  qtdContratos: number;
  qtdAbertos: number;
}

interface Detalhe {
  cliente: { id: number; nome: string; telefone: string | null; observacoes: string | null };
  contratos: ContratoVM[];
  resumo: ResumoCliente;
}

function Dado({ rotulo, valor, cor = "" }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="bg-panel px-3 py-3">
      <p className="rotulo">{rotulo}</p>
      <p className={`tnum mt-1.5 font-mono text-[15px] ${cor}`}>{valor}</p>
    </div>
  );
}

export default function ClienteDetalhePage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { dados, erro, carregando, recarregar } = useRecurso<Detalhe>(`/api/clientes/${id}`, [id]);
  const modalEdit = useModal();
  const modalExc = useModal();
  const { avisar } = useToast();

  const pagamentos = useMemo(() => {
    const lista = (dados?.contratos ?? []).flatMap((c) =>
      c.pagamentos.map((p) => ({ ...p, contratoId: c.id, clienteNome: c.clienteNome })),
    );
    return lista.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id));
  }, [dados]);

  const renovacoes = useMemo(
    () =>
      (dados?.contratos ?? []).flatMap((c) =>
        c.renovacoes.map((r) => ({ ...r, contratoId: c.id })),
      ),
    [dados],
  );

  async function excluirCliente() {
    if (!dados) return;
    try {
      await api(`/api/clientes/${id}`, { method: "DELETE" });
      avisar("Cliente excluído.");
      window.location.href = "/clientes";
    } catch (err) {
      avisar((err as Error).message, "erro");
      modalExc.fechar();
    }
  }

  if (carregando && !dados) return <Carga texto="Carregando cliente…" />;
  if (erro && !dados) return <ErroCaixa erro={erro} recarregar={recarregar} />;
  if (!dados) return null;

  const { cliente, contratos, resumo } = dados;
  const abertos = contratos.filter((c) => c.status !== "QUITADO");

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/clientes" className="mb-2 inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink">
            <ArrowLeft size={13} /> Clientes
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight">{cliente.nome}</h1>
            {abertos.length === 0 && contratos.length > 0 ? (
              <span className="border-l-2 border-positive pl-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-positive">
                Sem débito
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            {cliente.telefone ?? "Sem telefone"} · {resumo.qtdContratos} contrato(s) ·{" "}
            {resumo.qtdAbertos} em aberto
          </p>
        </div>
        <div className="flex gap-2">
          <Btn onClick={modalEdit.abrir}>
            <Pencil size={14} /> Editar
          </Btn>
          <Btn variant="danger" onClick={modalExc.abrir}>
            <Trash2 size={14} />
          </Btn>
        </div>
      </header>

      <section className="cartao grid gap-px bg-line grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        <Dado
          rotulo="Saldo devedor"
          valor={fmtBRL(resumo.saldoDevedorCents)}
          cor={resumo.saldoDevedorCents > 0 ? "text-accent" : "text-positive"}
        />
        <Dado rotulo="Total emprestado" valor={fmtBRL(resumo.emprestadoCents)} />
        <Dado rotulo="Total recebido" valor={fmtBRL(resumo.recebidoCents)} cor="text-positive" />
        <Dado rotulo="Contratos" valor={String(resumo.qtdContratos)} />
        <Dado rotulo="Em aberto" valor={String(resumo.qtdAbertos)} cor="text-muted" />
      </section>

      {cliente.observacoes ? (
        <p className="rounded-xl border border-line bg-panel px-3 py-2.5 text-sm text-muted">
          {cliente.observacoes}
        </p>
      ) : null}

      <section>
        <h2 className="mb-2 text-sm font-semibold tracking-wide">Histórico de contratos</h2>
        <ContratosTabela
          contratos={contratos}
          vazioTitulo="Nenhum contrato para este cliente"
          vazioSub="Crie um contrato na tela Contratos."
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="cartao">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">
            Pagamentos ({pagamentos.length})
          </h2>
          {pagamentos.length ? (
            <ul className="divide-y divide-line">
              {pagamentos.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate">
                      <span className="tnum font-mono text-muted">{fmtData(p.data)}</span>
                      <span className="ml-2 text-faint">contrato #{p.contratoId}</span>
                    </p>
                    <p className="text-[11px] text-faint">{p.tipo}</p>
                  </div>
                  <span className="tnum font-mono text-positive">{fmtBRL(p.valorCents)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-faint">Nenhum pagamento registrado.</p>
          )}
        </section>

        <section className="cartao">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">
            Renovações ({renovacoes.length})
          </h2>
          {renovacoes.length ? (
            <ul className="divide-y divide-line">
              {renovacoes.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate">
                      <span className="tnum font-mono text-muted">{fmtData(r.dataPagamento)}</span>
                      <span className="ml-2 text-faint">ciclo {r.ciclo} · #{r.contratoId}</span>
                    </p>
                    <p className="text-[11px] text-faint">
                      {fmtData(r.vencimentoAnterior)} → {fmtData(r.novoVencimento)}
                    </p>
                  </div>
                  <span className="tnum font-mono text-info">{fmtBRL(r.valorPagoCents)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-faint">Nenhuma renovação registrada.</p>
          )}
        </section>
      </div>

      <Modal open={modalEdit.aberto} onClose={modalEdit.fechar} titulo="Editar cliente">
        <FormCliente
          inicial={cliente}
          onCancelar={modalEdit.fechar}
          onSalvo={() => {
            modalEdit.fechar();
            recarregar();
          }}
        />
      </Modal>

      <Modal open={modalExc.aberto} onClose={modalExc.fechar} titulo="Excluir cliente">
        <p className="text-sm leading-relaxed text-muted">
          Excluir <strong className="text-ink">{cliente.nome}</strong>? Clientes com contratos não podem
          ser excluídos — o histórico financeiro é preservado.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Btn variant="ghost" onClick={modalExc.fechar}>
            Cancelar
          </Btn>
          <Btn variant="danger" onClick={excluirCliente}>
            Excluir
          </Btn>
        </div>
      </Modal>
    </div>
  );
}
