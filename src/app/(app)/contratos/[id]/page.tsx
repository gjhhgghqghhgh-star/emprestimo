"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  Btn,
  Carga,
  ErroCaixa,
  Field,
  Input,
  Modal,
  Select,
  StatusTag,
  useModal,
  useRecurso,
  useToast,
} from "@/components/ui";
import { FormMovimento } from "@/components/formularios";
import { api } from "@/lib/ui-helpers";
import { fmtBRL, fmtData } from "@/lib/finance";
import type { ContratoVM } from "@/lib/tipos";

function Dado({ rotulo, valor, cor = "" }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="bg-panel px-3 py-3">
      <p className="rotulo">{rotulo}</p>
      <p className={`tnum mt-1.5 font-mono text-[15px] ${cor}`}>{valor}</p>
    </div>
  );
}

export default function ContratoDetalhePage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const { dados, erro, carregando, recarregar, setDados } = useRecurso<{ contrato: ContratoVM }>(
    `/api/contratos/${id}`,
    [id],
  );
  const { avisar } = useToast();

  const modalPag = useModal();
  const modalRen = useModal();
  const modalQui = useModal();
  const modalEdit = useModal();

  const c = dados?.contrato;

  async function removerPagamento(pagId: number) {
    if (!confirm("Excluir este pagamento? O histórico será atualizado e uma renovação vinculada, se houver, será desfeita.")) return;
    try {
      await api(`/api/pagamentos/${pagId}`, { method: "DELETE" });
      avisar("Pagamento excluído.");
      recarregar();
    } catch (err) {
      avisar((err as Error).message, "erro");
    }
  }

  async function excluirContrato() {
    if (!c) return;
    if (!confirm(`Excluir o contrato #${c.id} de ${c.clienteNome}? Todos os pagamentos e renovações serão removidos.`)) return;
    try {
      await api(`/api/contratos/${c.id}`, { method: "DELETE" });
      avisar("Contrato excluído.");
      router.push("/contratos");
      router.refresh();
    } catch (err) {
      avisar((err as Error).message, "erro");
    }
  }

  if (carregando && !c) return <Carga texto="Carregando contrato…" />;
  if (erro && !c) return <ErroCaixa erro={erro} recarregar={recarregar} />;
  if (!c) return null;

  const quitado = c.status === "QUITADO";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/contratos"
            className="mb-2 inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"
          >
            <ArrowLeft size={13} /> Contratos
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight">{c.clienteNome}</h1>
            <StatusTag status={c.status} />
          </div>
          <p className="tnum mt-1 font-mono text-xs text-faint">
            Contrato #{c.id} · empréstimo em {fmtData(c.dataEmprestimo)} · {c.modalidade} · taxa {c.taxa}%
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={modalPag.abrir} disabled={quitado}>
            <Plus size={14} /> Pagamento
          </Btn>
          <Btn onClick={modalRen.abrir} disabled={quitado}>
            <RefreshCw size={14} /> Renovar
          </Btn>
          <Btn onClick={modalQui.abrir} disabled={quitado}>
            <CheckCircle2 size={14} /> Quitar
          </Btn>
          <Btn onClick={modalEdit.abrir}>
            <Pencil size={14} /> Editar
          </Btn>
          <Btn variant="danger" onClick={excluirContrato}>
            <Trash2 size={14} />
          </Btn>
        </div>
      </header>

      {/* Faixa de números */}
      <section className="cartao grid gap-px bg-line grid-cols-2 md:grid-cols-4">
        <Dado rotulo="Capital" valor={fmtBRL(c.capitalCents)} />
        <Dado rotulo={`Juros ${c.taxa}%`} valor={fmtBRL(c.jurosCents)} cor="text-muted" />
        <Dado rotulo="Total do contrato" valor={fmtBRL(c.totalCents)} />
        <Dado rotulo="Multa de atraso" valor={fmtBRL(c.multaCents)} cor={c.diasAtraso > 0 ? "text-negative" : "text-faint"} />
        <Dado
          rotulo="Total em débito"
          valor={fmtBRL(c.totalEmDebitoCents)}
          cor={quitado ? "text-positive" : "text-negative"}
        />
        <Dado rotulo="Recebido" valor={fmtBRL(c.recebidoCents)} cor="text-positive" />
        <Dado
          rotulo="Saldo devedor"
          valor={fmtBRL(c.saldoCents)}
          cor={quitado ? "text-positive" : "text-accent"}
        />
        <Dado
          rotulo={`Vencimento Atual | Atraso · ${c.diasAtraso} dia(s)`}
          valor={fmtData(c.vencimentoAtual)}
          cor={c.status === "ATRASADO" ? "text-negative" : c.status === "HOJE" ? "text-accent" : ""}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Dados e cálculo */}
        <section className="cartao">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Dados e cálculo</h2>
          <dl className="grid grid-cols-2 sm:grid-cols-3">
            {[
              ["Cliente", c.clienteNome],
              ["Telefone", c.clienteTelefone ?? "—"],
              ["Data do empréstimo", fmtData(c.dataEmprestimo)],
              ["Modalidade", c.modalidade === "quinzenal" ? "Quinzenal (15 dias)" : "Mensal"],
              ["Capital", fmtBRL(c.capitalCents)],
              ["Taxa de juros", `${c.taxa}%`],
              ["Juros (1× sobre o capital)", fmtBRL(c.jurosCents)],
              ["Total do contrato", fmtBRL(c.totalCents)],
              ["Multa de atraso (total)", fmtBRL(c.multaCents)],
              ["· de ciclos anteriores", fmtBRL(c.multaAcumuladaCents)],
              ["Total em débito", fmtBRL(c.totalEmDebitoCents)],
              ["Saldo devedor", fmtBRL(c.saldoCents)],
              ["1º vencimento", fmtData(c.vencimentoOriginal)],
              ["Dia de referência", String(c.diaReferencia)],
              ["Próximo vencimento", fmtData(c.proximoVencimento)],
              ["Quitação", c.quitadoEm ? fmtData(c.quitadoEm) : "—"],
              ["Renovações", String(c.qtdRenovacoes)],
              ["Juros de atraso", "R$ 20,00 / dia"],
              ["Renovação", `≥ ${fmtBRL(c.jurosCents)} e ≤ ${fmtBRL(c.saldoCents)}`],
              ["Situação", c.status],
            ].map(([rot, val]) => (
              <div key={rot} className="bg-panel px-3 py-2.5">
                <dt className="text-[11px] text-faint">{rot}</dt>
                <dd className="tnum mt-0.5 font-mono text-[13px]">{val}</dd>
              </div>
            ))}
          </dl>
          <div className="px-4 py-3 text-[11px] leading-relaxed text-faint">
            Juros calculados uma única vez sobre o capital inicial. A multa de atraso (R$&nbsp;20 por
            dia) entra no saldo devedor: <strong className="text-muted">total em débito = total do
            contrato + multa − o que já foi recebido</strong>. O cálculo do atraso é interrompido
            quando existe pagamento registrado — a contagem vai do vencimento até a data do último
            pagamento feito depois do vencimento, ou até hoje quando não há pagamento posterior. Uma
            renovação interrompe o cálculo, mas não apaga a multa já acumulada — ela continua no
            saldo devedor. O novo vencimento é contado a partir do vencimento anterior (15 dias ou 1
            mês): os dias de atraso não são somados a ele. Renovação aceita pagamentos ≥ aos juros e
            ≤ ao total em débito.
            {c.observacoes ? (
              <span className="mt-2 block text-muted">Observações: {c.observacoes}</span>
            ) : null}
          </div>
        </section>

        {/* Vencimentos e renovações */}
        <section className="cartao">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">
            Vencimentos e renovações
          </h2>
          <ol className="divide-y divide-line">
            <li className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-sm">1º vencimento</p>
                <p className="text-[11px] text-faint">Data do empréstimo + ciclo inicial</p>
              </div>
              <span className="tnum font-mono text-sm">{fmtData(c.vencimentoOriginal)}</span>
            </li>
            {c.renovacoes.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm">
                    Renovação {r.ciclo} · pago em {fmtData(r.dataPagamento)}
                  </p>
                  <p className="text-[11px] text-faint">
                    {fmtData(r.vencimentoAnterior)} → {fmtData(r.novoVencimento)}
                    {r.multaAcumuladaCents > 0
                      ? ` · multa congelada ${fmtBRL(r.multaAcumuladaCents)}`
                      : ""}
                  </p>
                </div>
                <span className="tnum font-mono text-sm text-info">{fmtBRL(r.valorPagoCents)}</span>
              </li>
            ))}
            {!quitado && c.proximoVencimento ? (
              <li className="flex items-center justify-between gap-3 bg-positive/5 px-4 py-3">
                <div>
                  <p className="text-sm text-accent">Próximo vencimento</p>
                  <p className="text-[11px] text-faint">
                    {c.modalidade === "quinzenal" ? "ciclo de 15 dias" : "próximo mês, dia de referência"}
                  </p>
                </div>
                <span className="tnum font-mono text-sm text-accent">
                  {fmtData(c.proximoVencimento)}
                </span>
              </li>
            ) : null}
            {c.renovacoes.length === 0 && !c.proximoVencimento ? (
              <li className="px-4 py-4 text-sm text-faint">Sem renovações registradas.</li>
            ) : null}
          </ol>
        </section>
      </div>

      {/* Pagamentos */}
      <section className="cartao">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">Pagamentos ({c.pagamentos.length})</h2>
          <span className="text-xs text-muted">
            Recebido: <strong className="tnum font-mono text-positive">{fmtBRL(c.recebidoCents)}</strong>
          </span>
        </div>
        {c.pagamentos.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line bg-panel2">
                  <th className="rotulo px-4 py-2 text-left">Data</th>
                  <th className="rotulo px-4 py-2 text-left">Tipo</th>
                  <th className="rotulo px-4 py-2 text-left">Observação</th>
                  <th className="rotulo px-4 py-2 text-right">Valor</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {c.pagamentos.map((p) => (
                  <tr key={p.id} className="border-b border-line/70 last:border-b-0 hover:bg-panel2">
                    <td className="tnum px-4 py-2.5 font-mono">{fmtData(p.data)}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`text-[11px] font-semibold tracking-wide ${
                          p.tipo === "RENOVACAO"
                            ? "text-info"
                            : p.tipo === "QUITACAO"
                              ? "text-positive"
                              : "text-muted"
                        }`}
                      >
                        {p.tipo}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-muted">{p.observacao ?? "—"}</td>
                    <td className="tnum px-4 py-2.5 text-right font-mono">{fmtBRL(p.valorCents)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={() => removerPagamento(p.id)}
                        aria-label="Excluir pagamento"
                        className="rounded p-1 text-faint transition-colors hover:bg-negative/10 hover:text-negative"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-6 text-sm text-faint">
            Nenhum pagamento registrado. O atraso é contado a partir do vencimento.
          </p>
        )}
      </section>

      {/* Modais */}
      <Modal open={modalPag.aberto} onClose={modalPag.fechar} titulo="Registrar pagamento">
        <FormMovimento
          contratoId={c.id}
          modo="pagamento"
          saldoCents={c.saldoCents}
          jurosCents={c.jurosCents}
          totalCents={c.totalCents}
          onCancelar={modalPag.fechar}
          onSalvo={() => {
            modalPag.fechar();
            recarregar();
          }}
        />
      </Modal>

      <Modal open={modalRen.aberto} onClose={modalRen.fechar} titulo="Renovar contrato">
        <FormMovimento
          contratoId={c.id}
          modo="renovacao"
          saldoCents={c.saldoCents}
          jurosCents={c.jurosCents}
          totalCents={c.totalCents}
          onCancelar={modalRen.fechar}
          onSalvo={() => {
            modalRen.fechar();
            recarregar();
          }}
        />
      </Modal>

      <Modal open={modalQui.aberto} onClose={modalQui.fechar} titulo="Quitar contrato">
        <FormMovimento
          contratoId={c.id}
          modo="quitacao"
          saldoCents={c.saldoCents}
          jurosCents={c.jurosCents}
          totalCents={c.totalCents}
          onCancelar={modalQui.fechar}
          onSalvo={() => {
            modalQui.fechar();
            recarregar();
          }}
        />
      </Modal>

      <Modal open={modalEdit.aberto} onClose={modalEdit.fechar} titulo="Editar contrato">
        <FormEdicao
          contrato={c}
          onCancelar={modalEdit.fechar}
          onSalvo={() => {
            modalEdit.fechar();
            recarregar();
          }}
        />
      </Modal>
    </div>
  );
}

function FormEdicao({
  contrato,
  onSalvo,
  onCancelar,
}: {
  contrato: ContratoVM;
  onSalvo: () => void;
  onCancelar: () => void;
}) {
  const { avisar } = useToast();
  const [dataEmprestimo, setDataEmprestimo] = useState(contrato.dataEmprestimo);
  const [modalidade, setModalidade] = useState(contrato.modalidade);
  const [capital, setCapital] = useState((contrato.capitalCents / 100).toFixed(2).replace(".", ","));
  const [taxa, setTaxa] = useState(String(contrato.taxa));
  const [observacoes, setObservacoes] = useState(contrato.observacoes ?? "");
  const [salvando, setSalvando] = useState(false);
  const bloqueado = contrato.pagamentos.length > 0;

  async function salvar() {
    setSalvando(true);
    try {
      await api(`/api/contratos/${contrato.id}`, {
        method: "PATCH",
        body: JSON.stringify({ dataEmprestimo, modalidade, capital, taxa, observacoes }),
      });
      avisar("Contrato atualizado.");
      onSalvo();
    } catch (err) {
      avisar((err as Error).message, "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4">
      {bloqueado ? (
        <p className="rounded-xl border border-line bg-panel2 px-3 py-2 text-xs leading-relaxed text-muted">
          Este contrato já possui pagamentos. Por integridade financeira, os valores (capital, taxa,
          datas e modalidade) ficam fixados; é possível alterar observações e o cliente.
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Data do empréstimo">
          <Input
            type="date"
            value={dataEmprestimo}
            onChange={(e) => setDataEmprestimo(e.target.value)}
            disabled={bloqueado}
          />
        </Field>
        <Field label="Modalidade">
          <Select
            value={modalidade}
            onChange={(e) => setModalidade(e.target.value as typeof modalidade)}
            disabled={bloqueado}
          >
            <option value="quinzenal">Quinzenal (15 dias)</option>
            <option value="mensal">Mensal</option>
          </Select>
        </Field>
        <Field label="Capital (R$)">
          <Input
            value={capital}
            onChange={(e) => setCapital(e.target.value)}
            inputMode="decimal"
            disabled={bloqueado}
          />
        </Field>
        <Field label="Taxa de juros (%)">
          <Select value={taxa} onChange={(e) => setTaxa(e.target.value)} disabled={bloqueado}>
            <option value="40">40%</option>
            <option value="50">50%</option>
          </Select>
        </Field>
        <Field label="Observações" className="sm:col-span-2">
          <Input
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            placeholder="Opcional"
          />
        </Field>
      </div>

      <div className="flex justify-end gap-2">
        <Btn variant="ghost" onClick={onCancelar}>
          Cancelar
        </Btn>
        <Btn variant="primary" onClick={salvar} carregando={salvando}>
          Salvar alterações
        </Btn>
      </div>
    </div>
  );
}
