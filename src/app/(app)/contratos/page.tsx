"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Btn, Carga, ErroCaixa, Input, Modal, Select, useModal, useRecurso, useToast } from "@/components/ui";
import { ContratosTabela } from "@/components/tabela-contratos";
import { FormContrato, type ClienteOpcao } from "@/components/formularios";
import type { ContratoVM } from "@/lib/tipos";
import type { StatusContrato } from "@/lib/finance";

const SITUACOES: (StatusContrato | "")[] = [
  "",
  "ATRASADO",
  "HOJE",
  "EM ABERTO",
  "ATIVO",
  "RENOVADO",
  "QUITADO",
];

export default function ContratosPage() {
  const { dados, erro, carregando, recarregar } = useRecurso<{ contratos: ContratoVM[] }>("/api/contratos");
  const { dados: clientesDados } = useRecurso<{ clientes: ClienteOpcao[] }>("/api/clientes");
  const modal = useModal();
  const { avisar } = useToast();

  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState("");
  const [modalidade, setModalidade] = useState("");

  const lista = useMemo(() => {
    let l = dados?.contratos ?? [];
    const q = busca.trim().toLowerCase();
    if (q) l = l.filter((c) => c.clienteNome.toLowerCase().includes(q) || String(c.id) === q);
    if (situacao) l = l.filter((c) => c.status === situacao);
    if (modalidade) l = l.filter((c) => c.modalidade === modalidade);
    return l;
  }, [dados, busca, situacao, modalidade]);

  const totais = useMemo(() => {
    const abertos = lista.filter((c) => c.status !== "QUITADO");
    return {
      capital: abertos.reduce((s, c) => s + c.capitalCents, 0),
      saldo: abertos.reduce((s, c) => s + Math.max(0, c.saldoCents), 0),
      recebido: lista.reduce((s, c) => s + c.recebidoCents, 0),
    };
  }, [lista]);

  const filtrando = Boolean(busca || situacao || modalidade);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Contratos</h1>
          <p className="mt-1 text-sm text-muted">
            {dados ? `${dados.contratos.length} contrato(s) no total` : ""}
          </p>
        </div>
        <Btn variant="primary" onClick={modal.abrir}>
          <Plus size={15} /> Novo contrato
        </Btn>
      </header>

      <div className="flex flex-col gap-2 cartao p-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por cliente ou nº do contrato"
            className="!pl-8"
          />
        </div>
        <Select value={situacao} onChange={(e) => setSituacao(e.target.value)} className="sm:w-44">
          {SITUACOES.map((s) => (
            <option key={s || "todas"} value={s}>
              {s ? s.charAt(0) + s.slice(1).toLowerCase() : "Todas as situações"}
            </option>
          ))}
        </Select>
        <Select value={modalidade} onChange={(e) => setModalidade(e.target.value)} className="sm:w-40">
          <option value="">Todas modalidades</option>
          <option value="quinzenal">Quinzenal</option>
          <option value="mensal">Mensal</option>
        </Select>
        {filtrando ? (
          <Btn
            variant="ghost"
            onClick={() => {
              setBusca("");
              setSituacao("");
              setModalidade("");
            }}
          >
            Limpar
          </Btn>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 px-1 text-xs text-muted">
        <span>
          Capital em aberto:{" "}
          <strong className="tnum font-mono font-medium text-ink">
            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totais.capital / 100)}
          </strong>
        </span>
        <span>
          Saldo em aberto (com multa):{" "}
          <strong className="tnum font-mono font-medium text-accent">
            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totais.saldo / 100)}
          </strong>
        </span>
        <span>
          Recebido:{" "}
          <strong className="tnum font-mono font-medium text-positive">
            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(totais.recebido / 100)}
          </strong>
        </span>
        <span>
          Exibindo <strong className="font-medium text-ink">{lista.length}</strong>
        </span>
      </div>

      {erro ? <ErroCaixa erro={erro} recarregar={recarregar} /> : null}
      {carregando && !dados ? <Carga /> : null}

      {dados ? (
        <ContratosTabela
          contratos={lista}
          vazioTitulo={filtrando ? "Nenhum contrato corresponde aos filtros" : "Nenhum contrato cadastrado"}
          vazioSub={
            filtrando
              ? "Ajuste a busca ou os filtros de situação."
              : "Cadastre o primeiro contrato para começar a controlar."
          }
        />
      ) : null}

      <Modal open={modal.aberto} onClose={modal.fechar} titulo="Novo contrato" larga>
        <FormContrato
          clientes={clientesDados?.clientes ?? []}
          onCancelar={modal.fechar}
          onSalvo={() => {
            modal.fechar();
            recarregar();
          }}
        />
      </Modal>
    </div>
  );
}
