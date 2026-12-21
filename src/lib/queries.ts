import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { clientes, contratos, pagamentos, renovacoes, type Contrato } from "@/db/schema";
import {
  calcularAtraso,
  calcularContrato,
  centsToDb,
  hojeISO,
  proximoVencimento,
  statusContrato,
  toCents,
  type Modalidade,
  type StatusContrato,
} from "@/lib/finance";

import type { ContratoVM, PagamentoVM, RenovacaoVM, ResumoDashboard } from "@/lib/tipos";

export type { ContratoVM, PagamentoVM, RenovacaoVM, ResumoDashboard };

function num(v: unknown): number {
  return toCents(typeof v === "string" ? v : String(v ?? "0"));
}

export function montarContratoVM(
  c: Contrato,
  clienteNome: string,
  clienteTelefone: string | null,
  pags: PagamentoVM[],
  rents: RenovacaoVM[],
  hoje = hojeISO(),
): ContratoVM {
  const capitalCents = num(c.capital);
  const jurosCents = num(c.juros);
  const totalCents = num(c.total);
  const recebidoCents = pags.reduce((s, p) => s + p.valorCents, 0);

  // A multa de atraso compõe o saldo devedor. A parte já congelada por renovações
  // anteriores é preservada — interromper o cálculo não significa apagá-lo.
  const atraso = calcularAtraso(
    c.vencimentoAtual,
    pags.map((p) => p.data),
    hoje,
    c.quitadoEm,
  );
  const multaAcumuladaCents = rents.length ? rents[rents.length - 1].multaAcumuladaCents : 0;
  const multaCents = multaAcumuladaCents + atraso.multa;
  const totalEmDebitoCents = totalCents + multaCents;
  const saldoCents = totalEmDebitoCents - recebidoCents;

  const status = statusContrato(
    {
      vencimentoAtual: c.vencimentoAtual,
      saldoCents,
      recebidoCents,
      quitadoEm: c.quitadoEm,
      renovacoes: rents.length,
    },
    hoje,
  );
  const quitado = status === "QUITADO";
  return {
    id: c.id,
    clienteId: c.clienteId,
    clienteNome,
    clienteTelefone,
    dataEmprestimo: c.dataEmprestimo,
    modalidade: c.modalidade as Modalidade,
    capitalCents,
    taxa: Number(c.taxaJuros),
    jurosCents,
    totalCents,
    totalEmDebitoCents,
    vencimentoOriginal: c.vencimentoOriginal,
    vencimentoAtual: c.vencimentoAtual,
    // A previsão parte da data de referência atual; renovações reais usam a data do pagamento.
    proximoVencimento: quitado
      ? null
      : proximoVencimento(c.vencimentoAtual, hoje, c.modalidade as Modalidade, c.diaReferencia),
    diaReferencia: c.diaReferencia,
    quitadoEm: c.quitadoEm,
    observacoes: c.observacoes,
    recebidoCents,
    saldoCents,
    diasAtraso: atraso.dias,
    multaCents,
    multaAcumuladaCents,
    status,
    elegivelRenovacao:
      !quitado && jurosCents > 0 && recebidoCents >= jurosCents && recebidoCents <= totalEmDebitoCents,
    qtdRenovacoes: rents.length,
    pagamentos: pags,
    renovacoes: rents,
    criadoEm: c.criadoEm,
  };
}

async function carregarMovimentos(ids: number[]) {
  if (!ids.length) return { pags: new Map<number, PagamentoVM[]>(), rents: new Map<number, RenovacaoVM[]>() };
  const [pags, rents] = await Promise.all([
    db.select().from(pagamentos).where(inArray(pagamentos.contratoId, ids)).orderBy(asc(pagamentos.data), asc(pagamentos.id)),
    db.select().from(renovacoes).where(inArray(renovacoes.contratoId, ids)).orderBy(asc(renovacoes.ciclo), asc(renovacoes.id)),
  ]);
  const pagsMap = new Map<number, PagamentoVM[]>();
  for (const p of pags) {
    const arr = pagsMap.get(p.contratoId) ?? [];
    arr.push({ id: p.id, data: p.data, valorCents: num(p.valor), tipo: p.tipo, observacao: p.observacao });
    pagsMap.set(p.contratoId, arr);
  }
  const rentsMap = new Map<number, RenovacaoVM[]>();
  for (const r of rents) {
    const arr = rentsMap.get(r.contratoId) ?? [];
    arr.push({
      id: r.id,
      dataPagamento: r.dataPagamento,
      valorPagoCents: num(r.valorPago),
      vencimentoAnterior: r.vencimentoAnterior,
      novoVencimento: r.novoVencimento,
      ciclo: r.ciclo,
      multaAcumuladaCents: num(r.multaAcumulada ?? 0),
    });
    rentsMap.set(r.contratoId, arr);
  }
  return { pags: pagsMap, rents: rentsMap };
}

/** Lista todos os contratos com valores já calculados (a base de dados é local e pequena). */
export async function listarContratos(usuarioId: number, hoje = hojeISO()): Promise<ContratoVM[]> {
  const cls = await db.select().from(clientes).where(eq(clientes.usuarioId, usuarioId));
  if (!cls.length) return [];
  const cs = await db
    .select()
    .from(contratos)
    .where(inArray(contratos.clienteId, cls.map((c) => c.id)))
    .orderBy(desc(contratos.vencimentoAtual));
  const nomes = new Map(cls.map((c) => [c.id, { nome: c.nome, tel: c.telefone }]));
  const { pags, rents } = await carregarMovimentos(cs.map((c) => c.id));
  return cs.map((c) => {
    const info = nomes.get(c.clienteId);
    return montarContratoVM(c, info?.nome ?? "—", info?.tel ?? null, pags.get(c.id) ?? [], rents.get(c.id) ?? [], hoje);
  });
}

export async function obterContrato(id: number, usuarioId: number, hoje = hojeISO()): Promise<ContratoVM | null> {
  const found = await db
    .select({ contrato: contratos, cliente: clientes })
    .from(contratos)
    .innerJoin(clientes, eq(clientes.id, contratos.clienteId))
    .where(and(eq(contratos.id, id), eq(clientes.usuarioId, usuarioId)))
    .limit(1);
  if (!found[0]) return null;
  const c = found[0].contrato;
  const cls = [found[0].cliente];
  const { pags, rents } = await carregarMovimentos([c.id]);
  return montarContratoVM(c, cls[0]?.nome ?? "—", cls[0]?.telefone ?? null, pags.get(c.id) ?? [], rents.get(c.id) ?? [], hoje);
}

export function resumoDashboard(lista: ContratoVM[]): ResumoDashboard {
  const quitados = lista.filter((c) => c.status === "QUITADO");
  const abertos = lista.filter((c) => c.status !== "QUITADO");
  return {
    capitalEmprestadoCents: abertos.reduce((s, c) => s + c.capitalCents, 0),
    totalRecebidoCents: lista.reduce((s, c) => s + c.recebidoCents, 0),
    saldoAbertoCents: abertos.reduce((s, c) => s + Math.max(0, c.saldoCents), 0),
    jurosContratadosCents: abertos.reduce((s, c) => s + c.jurosCents, 0),
    multaAtrasoCents: abertos.reduce((s, c) => s + c.multaCents, 0),
    qtdContratos: lista.length,
    qtdAtrasados: lista.filter((c) => c.status === "ATRASADO").length,
    qtdVencemHoje: lista.filter((c) => c.status === "HOJE").length,
    qtdQuitados: quitados.length,
    qtdAtivos: abertos.length,
    qtdElegiveisRenovacao: abertos.filter((c) => c.elegivelRenovacao).length,
  };
}

/** Contratos que precisam de atenção: atrasados, que vencem hoje e elegíveis para renovação. */
export function contratosEmAtencao(lista: ContratoVM[]): ContratoVM[] {
  const peso: Record<string, number> = { ATRASADO: 0, HOJE: 1 };
  return lista
    .filter((c) => c.status === "ATRASADO" || c.status === "HOJE" || c.elegivelRenovacao)
    .sort((a, b) => {
      const pa = peso[a.status] ?? 2;
      const pb = peso[b.status] ?? 2;
      if (pa !== pb) return pa - pb;
      if (a.status === "ATRASADO" && b.status === "ATRASADO" && a.diasAtraso !== b.diasAtraso)
        return b.diasAtraso - a.diasAtraso;
      return b.saldoCents - a.saldoCents;
    });
}

export { calcularContrato, centsToDb, proximoVencimento };
