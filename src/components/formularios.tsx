"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Btn, Field, Input, Select, Textarea, useToast } from "@/components/ui";
import { api } from "@/lib/ui-helpers";
import {
  calcularContrato,
  fmtBRL,
  fmtData,
  hojeISO,
  toCents,
  type Modalidade,
} from "@/lib/finance";

export interface ClienteOpcao {
  id: number;
  nome: string;
  telefone?: string | null;
}

/* ------------------------------------------------------------------ */
/* Cliente                                                             */
/* ------------------------------------------------------------------ */

export function FormCliente({
  inicial,
  onSalvo,
  onCancelar,
}: {
  inicial?: { id: number; nome: string; telefone: string | null; observacoes: string | null };
  onSalvo: () => void;
  onCancelar?: () => void;
}) {
  const { avisar } = useToast();
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [telefone, setTelefone] = useState(inicial?.telefone ?? "");
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? "");
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      if (inicial?.id) {
        await api(`/api/clientes/${inicial.id}`, {
          method: "PATCH",
          body: JSON.stringify({ nome, telefone, observacoes }),
        });
        avisar("Cliente atualizado.");
      } else {
        await api("/api/clientes", {
          method: "POST",
          body: JSON.stringify({ nome, telefone, observacoes }),
        });
        avisar("Cliente cadastrado.");
      }
      onSalvo();
    } catch (err) {
      avisar((err as Error).message, "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-4">
      <Field label="Nome" hint="Obrigatório">
        <Input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome completo" />
      </Field>
      <Field label="Telefone">
        <Input
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
          placeholder="(00) 00000-0000"
          inputMode="tel"
        />
      </Field>
      <Field label="Observações">
        <Textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          placeholder="Referências, endereço, observações…"
        />
      </Field>
      <div className="flex justify-end gap-2">
        {onCancelar ? (
          <Btn type="button" variant="ghost" onClick={onCancelar}>
            Cancelar
          </Btn>
        ) : null}
        <Btn type="submit" variant="primary" carregando={salvando}>
          Salvar
        </Btn>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Contrato                                                            */
/* ------------------------------------------------------------------ */

export function FormContrato({
  clientes,
  onSalvo,
  onCancelar,
}: {
  clientes: ClienteOpcao[];
  onSalvo: () => void;
  onCancelar: () => void;
}) {
  const { avisar } = useToast();
  const [clienteId, setClienteId] = useState<string>(clientes[0]?.id ? String(clientes[0].id) : "");
  const [novoCliente, setNovoCliente] = useState(clientes.length === 0);
  const [nomeCliente, setNomeCliente] = useState("");
  const [telefone, setTelefone] = useState("");
  const [dataEmprestimo, setDataEmprestimo] = useState(hojeISO());
  const [modalidade, setModalidade] = useState<Modalidade>("quinzenal");
  const [capital, setCapital] = useState("");
  const [taxa, setTaxa] = useState(40);
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);

  const capitalCents = toCents(capital);
  const previa = useMemo(() => {
    if (capitalCents <= 0 || !dataEmprestimo) return null;
    return calcularContrato(dataEmprestimo, modalidade, capitalCents, taxa);
  }, [capitalCents, dataEmprestimo, modalidade, taxa]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const payload: Record<string, unknown> = {
        dataEmprestimo,
        modalidade,
        capital,
        taxa,
        observacoes,
      };
      if (novoCliente || !clienteId) {
        payload.clienteNome = nomeCliente;
        payload.telefone = telefone;
      } else {
        payload.clienteId = Number(clienteId);
      }
      await api("/api/contratos", { method: "POST", body: JSON.stringify(payload) });
      avisar("Contrato criado.");
      onSalvo();
    } catch (err) {
      avisar((err as Error).message, "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Cliente" className="sm:col-span-2">
          {clientes.length > 0 && !novoCliente ? (
            <Select value={clienteId} onChange={(e) => setClienteId(e.target.value)} required>
              {clientes.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nome}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              value={nomeCliente}
              onChange={(e) => setNomeCliente(e.target.value)}
              placeholder="Nome do cliente"
              required
            />
          )}
          <button
            type="button"
            onClick={() => setNovoCliente((v) => !v)}
            className="mt-1.5 text-xs text-info hover:underline"
          >
            {novoCliente && clientes.length > 0
              ? "Selecionar cliente já cadastrado"
              : clientes.length > 0
                ? "Cadastrar novo cliente"
                : "Nenhum cliente cadastrado ainda — informe o nome abaixo"}
          </button>
        </Field>

        {novoCliente || !clienteId ? (
          <Field label="Telefone do novo cliente">
            <Input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(00) 00000-0000" />
          </Field>
        ) : null}

        <Field label="Data do empréstimo">
          <Input
            type="date"
            value={dataEmprestimo}
            onChange={(e) => setDataEmprestimo(e.target.value)}
            required
          />
        </Field>

        <Field label="Modalidade">
          <div className="grid grid-cols-2 gap-2">
            {(["quinzenal", "mensal"] as Modalidade[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModalidade(m)}
                className={`rounded border px-3 py-2 text-sm capitalize transition-colors ${
                  modalidade === m
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line2 bg-panel2 text-muted hover:text-ink"
                }`}
              >
                {m}
                <span className="block text-[10px] text-faint">
                  {m === "quinzenal" ? "vence a cada 15 dias" : "vence todo mês"}
                </span>
              </button>
            ))}
          </div>
        </Field>

        <Field label="Capital emprestado (R$)" hint="Ex.: 1.000 ou 1.000,50">
          <Input
            value={capital}
            onChange={(e) => setCapital(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            required
          />
        </Field>

        <Field label="Taxa de juros">
          <div className="grid grid-cols-2 gap-2">
            {[40, 50].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTaxa(t)}
                className={`rounded border px-3 py-2 font-mono text-sm transition-colors ${
                  taxa === t
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line2 bg-panel2 text-muted hover:text-ink"
                }`}
              >
                {t}%
              </button>
            ))}
          </div>
        </Field>

        <Field label="Observações" className="sm:col-span-2">
          <Input
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            placeholder="Opcional"
          />
        </Field>
      </div>

      <div className="rounded-xl border border-line bg-panel2 px-3 py-3">
        <p className="rotulo mb-2">Cálculo automático</p>
        {previa ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[11px] text-faint">Juros</dt>
              <dd className="tnum font-mono">{fmtBRL(previa.juros)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-faint">Total</dt>
              <dd className="tnum font-mono">{fmtBRL(previa.total)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-faint">1º vencimento</dt>
              <dd className="tnum font-mono">{fmtData(previa.vencimento)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-faint">Atraso</dt>
              <dd className="tnum font-mono text-muted">R$ 20,00/dia</dd>
            </div>
          </dl>
        ) : (
          <p className="text-xs text-faint">Informe a data e o capital para ver o cálculo.</p>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-faint">
          Juros calculados uma única vez sobre o capital inicial. Quinzenal: +15 dias. Mensal: +1 mês
          preservando o dia de referência.
        </p>
      </div>

      <div className="flex justify-end gap-2">
        <Btn type="button" variant="ghost" onClick={onCancelar}>
          Cancelar
        </Btn>
        <Btn type="submit" variant="primary" carregando={salvando}>
          Criar contrato
        </Btn>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Pagamento / Renovação / Quitação                                    */
/* ------------------------------------------------------------------ */

export function FormMovimento({
  contratoId,
  modo,
  saldoCents,
  jurosCents,
  totalCents,
  onSalvo,
  onCancelar,
}: {
  contratoId: number;
  modo: "pagamento" | "renovacao" | "quitacao";
  saldoCents: number;
  jurosCents: number;
  totalCents: number;
  onSalvo: () => void;
  onCancelar: () => void;
}) {
  const { avisar } = useToast();
  const [data, setData] = useState(hojeISO());
  const [valor, setValor] = useState(
    modo === "quitacao" ? (saldoCents / 100).toFixed(2).replace(".", ",") : "",
  );
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (modo === "quitacao") setValor((saldoCents / 100).toFixed(2).replace(".", ","));
  }, [modo, saldoCents]);

  const valorCents = toCents(valor);
  const regra =
    modo === "renovacao"
      ? valorCents > 0 && valorCents >= jurosCents && valorCents <= saldoCents
        ? "Valor elegível para renovação."
        : `Para renovar: pagamento ≥ ${fmtBRL(jurosCents)} (juros contratados) e ≤ ${fmtBRL(saldoCents)} (total em débito).`
      : modo === "quitacao"
        ? `A quitação cobre todo o total em débito: ${fmtBRL(saldoCents)}.`
        : `Total em débito: ${fmtBRL(saldoCents)} (total do contrato + multa de atraso − já recebido).`;

  const rotulo =
    modo === "renovacao" ? "Renovar contrato" : modo === "quitacao" ? "Quitar contrato" : "Registrar pagamento";

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    const caminho =
      modo === "renovacao"
        ? `/api/contratos/${contratoId}/renovar`
        : modo === "quitacao"
          ? `/api/contratos/${contratoId}/quitar`
          : `/api/contratos/${contratoId}/pagamentos`;
    try {
      const r = await api<{ novoVencimento?: string; contrato?: { status: string } }>(caminho, {
        method: "POST",
        body: JSON.stringify({ data, valor, observacao }),
      });
      if (modo === "renovacao" && r.novoVencimento) {
        avisar(
          r.contrato?.status === "QUITADO"
            ? "Valor cobre todo o débito: contrato renovado e quitado."
            : `Contrato renovado. Novo vencimento: ${fmtData(r.novoVencimento)}.`,
        );
      } else {
        avisar(`${rotulo} registrado.`);
      }
      onSalvo();
    } catch (err) {
      avisar((err as Error).message, "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Data">
          <Input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
        </Field>
        <Field label="Valor (R$)">
          <Input
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            required
          />
        </Field>
      </div>
      <Field label="Observação">
        <Input
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          placeholder="Opcional"
        />
      </Field>

      <div
        className={`border px-3 py-2.5 text-xs leading-relaxed ${
          modo === "renovacao" && valorCents > 0 && (valorCents < jurosCents || valorCents > saldoCents)
            ? "border-negative/40 bg-negative/10 text-[#ff9aa8]"
            : "border-line bg-panel2 text-muted"
        }`}
      >
        {regra}
      </div>

      <div className="flex justify-end gap-2">
        <Btn type="button" variant="ghost" onClick={onCancelar}>
          Cancelar
        </Btn>
        <Btn
          type="submit"
          variant={modo === "renovacao" ? "primary" : "outline"}
          carregando={salvando}
        >
          {rotulo}
        </Btn>
      </div>
    </form>
  );
}
