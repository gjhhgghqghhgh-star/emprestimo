"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Btn, Carga, ErroCaixa, Input, Modal, useModal, useRecurso, useToast, Vazio } from "@/components/ui";
import { FormCliente } from "@/components/formularios";
import { fmtBRL } from "@/lib/finance";
import type { ClienteVM } from "@/lib/tipos";

export default function ClientesPage() {
  const { dados, erro, carregando, recarregar } = useRecurso<{ clientes: ClienteVM[] }>("/api/clientes");
  const modal = useModal();
  const { avisar } = useToast();
  const [busca, setBusca] = useState("");

  const lista = useMemo(() => {
    const l = dados?.clientes ?? [];
    const q = busca.trim().toLowerCase();
    return q
      ? l.filter((c) => c.nome.toLowerCase().includes(q) || (c.telefone ?? "").includes(q))
      : l;
  }, [dados, busca]);

  const totalDevido = (dados?.clientes ?? []).reduce((s, c) => s + c.saldoDevedorCents, 0);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Clientes</h1>
          <p className="mt-1 text-sm text-muted">
            {dados ? `${dados.clientes.length} cliente(s) · saldo devedor total ${fmtBRL(totalDevido)}` : ""}
          </p>
        </div>
        <Btn variant="primary" onClick={modal.abrir}>
          <Plus size={15} /> Novo cliente
        </Btn>
      </header>

      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome ou telefone"
          className="!pl-8"
        />
      </div>

      {erro ? <ErroCaixa erro={erro} recarregar={recarregar} /> : null}
      {carregando && !dados ? <Carga /> : null}

      {dados && !lista.length ? (
        <Vazio
          titulo={busca ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
          sub={busca ? "Tente outro nome ou telefone." : "Cadastre o primeiro cliente para criar contratos."}
        />
      ) : null}

      {lista.length ? (
        <>
          <div className="hidden overflow-x-auto cartao md:block">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line bg-panel2">
                  {["Nome", "Telefone", "Contratos", "Saldo devedor", "Recebido", "Observações"].map((h, i) => (
                    <th
                      key={h}
                      className={`rotulo px-3 py-2.5 ${i < 2 || i === 5 ? "text-left" : "text-right"}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.id} className="border-b border-line/70 last:border-b-0 hover:bg-panel2">
                    <td className="px-3 py-2.5">
                      <Link href={`/clientes/${c.id}`} className="font-medium hover:text-accent">
                        {c.nome}
                      </Link>
                    </td>
                    <td className="tnum px-3 py-2.5 font-mono text-muted">{c.telefone ?? "—"}</td>
                    <td className="tnum px-3 py-2.5 text-right font-mono">
                      {c.qtdContratos}
                      {c.contratosAbertos > 0 ? (
                        <span className="ml-1 text-[11px] text-faint">({c.contratosAbertos} abertos)</span>
                      ) : null}
                    </td>
                    <td
                      className={`tnum px-3 py-2.5 text-right font-mono ${
                        c.saldoDevedorCents > 0 ? "text-accent" : "text-positive"
                      }`}
                    >
                      {fmtBRL(c.saldoDevedorCents)}
                    </td>
                    <td className="tnum px-3 py-2.5 text-right font-mono text-positive">
                      {fmtBRL(c.recebidoCents)}
                    </td>
                    <td className="max-w-[16rem] truncate px-3 py-2.5 text-faint">
                      {c.observacoes ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2 md:hidden">
            {lista.map((c) => (
              <Link
                key={c.id}
                href={`/clientes/${c.id}`}
                className="cartao px-3 py-3 transition-colors hover:border-line2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.nome}</p>
                    <p className="tnum font-mono text-[11px] text-faint">{c.telefone ?? "sem telefone"}</p>
                  </div>
                  <div className="text-right">
                    <p className="rotulo text-[10px]">Saldo devedor</p>
                    <p
                      className={`tnum font-mono text-sm ${
                        c.saldoDevedorCents > 0 ? "text-accent" : "text-positive"
                      }`}
                    >
                      {fmtBRL(c.saldoDevedorCents)}
                    </p>
                  </div>
                </div>
                <p className="mt-2 border-t border-line pt-2 text-[11px] text-faint">
                  {c.qtdContratos} contrato(s) · recebeu {fmtBRL(c.recebidoCents)}
                </p>
              </Link>
            ))}
          </div>
        </>
      ) : null}

      <Modal open={modal.aberto} onClose={modal.fechar} titulo="Novo cliente">
        <FormCliente
          onCancelar={modal.fechar}
          onSalvo={() => {
            modal.fechar();
            recarregar();
            avisar("Cliente cadastrado.");
          }}
        />
      </Modal>
    </div>
  );
}
