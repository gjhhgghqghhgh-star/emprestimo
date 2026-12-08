"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import {
  Btn,
  Carga,
  ErroCaixa,
  Field,
  Input,
  Modal,
  Select,
  useModal,
  useRecurso,
  useToast,
  Vazio,
} from "@/components/ui";
import { FormMovimento } from "@/components/formularios";
import { fmtBRL, fmtData } from "@/lib/finance";
import type { ContratoVM } from "@/lib/tipos";

interface LinhaPagamento {
  id: number;
  contratoId: number;
  clienteId: number;
  clienteNome: string;
  data: string;
  valorCents: number;
  tipo: string;
  observacao: string | null;
}

export default function PagamentosPage() {
  const { dados, erro, carregando, recarregar } = useRecurso<{
    pagamentos: LinhaPagamento[];
    totalCents: number;
  }>("/api/pagamentos");
  const { dados: contratosDados } = useRecurso<{ contratos: ContratoVM[] }>("/api/contratos");
  const modal = useModal();
  const { avisar } = useToast();

  const [busca, setBusca] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  const lista = useMemo(() => {
    const l = dados?.pagamentos ?? [];
    const q = busca.trim().toLowerCase();
    return l
      .filter((p) => (q ? p.clienteNome.toLowerCase().includes(q) || String(p.contratoId).includes(q) : true))
      .filter((p) => (de ? p.data >= de : true))
      .filter((p) => (ate ? p.data <= ate : true));
  }, [dados, busca, de, ate]);

  const total = lista.reduce((s, p) => s + p.valorCents, 0);
  const abertos = (contratosDados?.contratos ?? []).filter((c) => c.status !== "QUITADO");
    const [contratoSel, setContratoSel] = useState("");

  const contratoAtual = abertos.find((c) => String(c.id) === contratoSel);
  const filtroAtivo = Boolean(busca || de || ate);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Pagamentos</h1>
          <p className="mt-1 text-sm text-muted">
            {dados ? `${dados.pagamentos.length} registro(s) no histórico` : ""}
          </p>
        </div>
        <Btn variant="primary" onClick={modal.abrir} disabled={!abertos.length}>
          <Plus size={15} /> Registrar pagamento
        </Btn>
      </header>

      <div className="flex flex-col gap-2 cartao p-2.5 sm:flex-row sm:items-end">
        <div className="relative flex-1">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por cliente ou contrato"
            className="!pl-8"
          />
        </div>
        <label className="block">
          <span className="rotulo mb-1 block">De</span>
          <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label className="block">
          <span className="rotulo mb-1 block">Até</span>
          <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        </label>
        {filtroAtivo ? (
          <Btn
            variant="ghost"
            onClick={() => {
              setBusca("");
              setDe("");
              setAte("");
            }}
          >
            Limpar
          </Btn>
        ) : null}
      </div>

      <p className="px-1 text-xs text-muted">
        Total no período:{" "}
        <strong className="tnum font-mono text-sm text-positive">{fmtBRL(total)}</strong>
      </p>

      {erro ? <ErroCaixa erro={erro} recarregar={recarregar} /> : null}
      {carregando && !dados ? <Carga /> : null}

      {dados && !lista.length ? (
        <Vazio
          titulo={filtroAtivo ? "Nenhum pagamento no período" : "Nenhum pagamento registrado"}
          sub={filtroAtivo ? "Ajuste a busca ou as datas." : "Registre o primeiro recebimento."}
        />
      ) : null}

      {lista.length ? (
        <>
          <div className="hidden overflow-x-auto cartao md:block">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line bg-panel2">
                  {["Data", "Cliente", "Contrato", "Tipo", "Observação", "Valor"].map((h, i) => (
                    <th key={h} className={`rotulo px-3 py-2.5 ${i === 5 ? "text-right" : "text-left"}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id} className="border-b border-line/70 last:border-b-0 hover:bg-panel2">
                    <td className="tnum px-3 py-2.5 font-mono">{fmtData(p.data)}</td>
                    <td className="px-3 py-2.5">
                      <Link href={`/clientes/${p.clienteId}`} className="font-medium hover:text-accent">
                        {p.clienteNome}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`/contratos/${p.contratoId}`} className="tnum font-mono text-muted hover:text-accent">
                        #{p.contratoId}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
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
                    <td className="max-w-[18rem] truncate px-3 py-2.5 text-faint">{p.observacao ?? "—"}</td>
                    <td className="tnum px-3 py-2.5 text-right font-mono text-positive">{fmtBRL(p.valorCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col gap-2 md:hidden">
            {lista.map((p) => (
              <li key={p.id} className="cartao px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <Link href={`/contratos/${p.contratoId}`} className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.clienteNome}</p>
                    <p className="tnum font-mono text-[11px] text-faint">
                      {fmtData(p.data)} · #{p.contratoId} · {p.tipo}
                    </p>
                  </Link>
                  <span className="tnum font-mono text-sm text-positive">{fmtBRL(p.valorCents)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Modal open={modal.aberto} onClose={modal.fechar} titulo="Registrar pagamento">
        {contratoAtual ? (
          <div className="mb-4 rounded-xl border border-line bg-panel2 px-3 py-2.5 text-sm">
            <p className="font-medium">{contratoAtual.clienteNome}</p>
            <p className="tnum mt-1 font-mono text-xs text-muted">
              #{contratoAtual.id} · saldo {fmtBRL(contratoAtual.saldoCents)} · juros{" "}
              {fmtBRL(contratoAtual.jurosCents)} · total {fmtBRL(contratoAtual.totalCents)}
            </p>
          </div>
        ) : null}

        <Field label="Contrato" className="mb-4">
          <Select value={contratoSel} onChange={(e) => setContratoSel(e.target.value)} required>
            <option value="">Selecione…</option>
            {abertos.map((c) => (
              <option key={c.id} value={String(c.id)}>
                #{c.id} — {c.clienteNome} — saldo {fmtBRL(c.saldoCents)}
              </option>
            ))}
          </Select>
        </Field>

        {contratoAtual ? (
          <FormMovimento
            key={contratoAtual.id}
            contratoId={contratoAtual.id}
            modo="pagamento"
            saldoCents={contratoAtual.saldoCents}
            jurosCents={contratoAtual.jurosCents}
            totalCents={contratoAtual.totalCents}
            onCancelar={modal.fechar}
            onSalvo={() => {
              modal.fechar();
              setContratoSel("");
              recarregar();
            }}
          />
        ) : (
          <div className="flex justify-end">
            <Btn variant="ghost" onClick={modal.fechar}>
              Cancelar
            </Btn>
          </div>
        )}
      </Modal>
    </div>
  );
}
