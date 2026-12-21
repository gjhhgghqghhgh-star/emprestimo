import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { contratos, pagamentos, renovacoes } from "@/db/schema";
import { HttpError } from "@/lib/api";
import {
  calcularAtraso,
  calcularMulta,
  fmtBRL,
  hojeISO,
  podeRenovar,
  proximoVencimento,
  toCents,
  type Modalidade,
} from "@/lib/finance";

/** Débito de um contrato: total do contrato + multa de atraso − o que já foi recebido. */
function debitoDe(
  vencimento: string,
  datasPagamento: string[],
  totalCents: number,
  recebidoCents: number,
  quitadoEm: string | null,
  multaAcumuladaCents = 0,
  ultimaRenovacao: string | null = null,
  hoje = hojeISO(),
) {
  const multaCents = calcularMulta(vencimento, datasPagamento, hoje, quitadoEm, multaAcumuladaCents, ultimaRenovacao);
  const totalEmDebitoCents = totalCents + multaCents;
  return {
    multaCents,
    totalEmDebitoCents,
    saldoCents: Math.max(0, totalEmDebitoCents - recebidoCents),
  };
}

/** Multa congelada e data da última renovação do contrato. */
async function ultimaRenovacaoDe(contratoId: number) {
  const rents = await db
    .select({ multaAcumulada: renovacoes.multaAcumulada, data: renovacoes.dataPagamento })
    .from(renovacoes)
    .where(eq(renovacoes.contratoId, contratoId))
    .orderBy(asc(renovacoes.ciclo), asc(renovacoes.id));
  const ultima = rents[rents.length - 1];
  return {
    multaAcumuladaCents: toCents(ultima?.multaAcumulada ?? 0),
    data: ultima?.data ?? null,
  };
}

/**
 * Recalcula os campos derivados de um contrato a partir do histórico:
 *  - vencimento atual = último ciclo de renovação (ou o vencimento original);
 *  - quitadoEm = data em que a soma dos pagamentos alcançou o total em débito
 *    (total + multa de atraso), com a multa congelando nessa data.
 * Nunca apaga histórico: apenas deriva os campos a partir dele.
 */
export async function sincronizarContrato(contratoId: number, restaurarOriginal = false) {
  const rows = await db.select().from(contratos).where(eq(contratos.id, contratoId)).limit(1);
  const c = rows[0];
  if (!c) throw new HttpError("Contrato não encontrado.", 404);

  const [pags, rents] = await Promise.all([
    db
      .select()
      .from(pagamentos)
      .where(eq(pagamentos.contratoId, contratoId))
      .orderBy(asc(pagamentos.data), asc(pagamentos.id)),
    db
      .select()
      .from(renovacoes)
      .where(eq(renovacoes.contratoId, contratoId))
      .orderBy(asc(renovacoes.ciclo), asc(renovacoes.id)),
  ]);

  // Com renovações, o vencimento vem do último ciclo. Sem renovações, o valor atual
  // é mantido (ele pode ter sido importado da planilha), a menos que uma renovação
  // tenha sido removida — nesse caso volta ao vencimento original.
  const vencimentoAtual = rents.length
    ? rents[rents.length - 1].novoVencimento
    : restaurarOriginal
      ? c.vencimentoOriginal
      : c.vencimentoAtual;

  const totalCents = toCents(c.total);
  const datas = pags.map((p) => p.data);
  const hoje = hojeISO();
  // Multa já congelada por renovações anteriores: interromper o cálculo não apaga.
  const multaAcumuladaCents = rents.length
    ? toCents(rents[rents.length - 1].multaAcumulada ?? 0)
    : 0;

  // A multa congela na data da quitação; a quitação depende da multa. Resolvido
  // por ponto fixo (a sequência converge em poucas iterações).
  let referencia: string | null = c.quitadoEm;
  let quitadoEm: string | null = null;
  let multaCents = 0;
  let totalEmDebitoCents = totalCents;
  let acumulado = 0;
  for (let i = 0; i < 5; i++) {
    multaCents =
      multaAcumuladaCents + calcularAtraso(vencimentoAtual, datas, hoje, referencia, rents.at(-1)?.dataPagamento).multa;
    totalEmDebitoCents = totalCents + multaCents;
    acumulado = 0;
    let achou: string | null = null;
    for (const p of pags) {
      acumulado += toCents(p.valor);
      if (!achou && acumulado >= totalEmDebitoCents) achou = p.data;
    }
    const estavel = achou === referencia;
    quitadoEm = achou;
    referencia = achou;
    if (estavel) break;
  }

  const patch: Partial<typeof contratos.$inferInsert> = { quitadoEm, atualizadoEm: new Date() };
  if (rents.length || restaurarOriginal) patch.vencimentoAtual = vencimentoAtual;
  await db.update(contratos).set(patch).where(eq(contratos.id, contratoId));

  return {
    quitadoEm,
    vencimentoAtual: patch.vencimentoAtual ?? c.vencimentoAtual,
    recebidoCents: acumulado,
    multaCents,
    multaAcumuladaCents,
    totalEmDebitoCents,
    saldoCents: Math.max(0, totalEmDebitoCents - acumulado),
    totalCents,
  };
}

export interface MovimentoEntrada {
  data: string;
  valorCents: number;
  observacao?: string | null;
}

/** Registra um pagamento parcial ou integral. */
export async function registrarPagamento(contratoId: number, entrada: MovimentoEntrada) {
  const rows = await db.select().from(contratos).where(eq(contratos.id, contratoId)).limit(1);
  const c = rows[0];
  if (!c) throw new HttpError("Contrato não encontrado.", 404);
  if (c.quitadoEm) throw new HttpError("Este contrato já está quitado.");
  if (!entrada.data || !/^\d{4}-\d{2}-\d{2}$/.test(entrada.data)) throw new HttpError("Informe uma data válida.");
  if (!Number.isFinite(entrada.valorCents) || entrada.valorCents <= 0) throw new HttpError("Informe um valor maior que zero.");

  const inseridos = await db
    .insert(pagamentos)
    .values({
      contratoId,
      data: entrada.data,
      valor: (entrada.valorCents / 100).toFixed(2),
      tipo: "PAGAMENTO",
      observacao: entrada.observacao?.trim() || null,
    })
    .returning();

  const sync = await sincronizarContrato(contratoId);
  return { pagamento: inseridos[0], sincronizado: sync };
}

/** Registra uma renovação: pagamento >= juros e <= total em débito. */
export async function renovarContrato(contratoId: number, entrada: MovimentoEntrada) {
  const rows = await db.select().from(contratos).where(eq(contratos.id, contratoId)).limit(1);
  const c = rows[0];
  if (!c) throw new HttpError("Contrato não encontrado.", 404);
  if (c.quitadoEm) throw new HttpError("Este contrato já está quitado.");
  if (!entrada.data || !/^\d{4}-\d{2}-\d{2}$/.test(entrada.data)) throw new HttpError("Informe uma data válida.");
  if (!Number.isFinite(entrada.valorCents) || entrada.valorCents <= 0) throw new HttpError("Informe um valor maior que zero.");

  const [pags, ultima] = await Promise.all([
    db
      .select()
      .from(pagamentos)
      .where(eq(pagamentos.contratoId, contratoId))
      .orderBy(asc(pagamentos.data), asc(pagamentos.id)),
    ultimaRenovacaoDe(contratoId),
  ]);
  const { multaAcumuladaCents } = ultima;
  const recebidoCents = pags.reduce((s, p) => s + toCents(p.valor), 0);
  const datas = pags.map((p) => p.data);

  const jurosCents = toCents(c.juros);
  const debito = debitoDe(
    c.vencimentoAtual,
    datas,
    toCents(c.total),
    recebidoCents,
    c.quitadoEm,
    multaAcumuladaCents,
    ultima.data,
  );
  if (debito.saldoCents <= 0) throw new HttpError("Este contrato já está quitado.");

  if (!podeRenovar(entrada.valorCents, jurosCents, debito.saldoCents)) {
    throw new HttpError(
      entrada.valorCents > debito.saldoCents
        ? `O valor informado é maior que o total em débito (${fmtBRL(debito.saldoCents)}).`
        : `Para renovar, o pagamento deve ser igual ou superior aos juros contratados (${fmtBRL(jurosCents)}) e menor ou igual ao total em débito (${fmtBRL(debito.saldoCents)}).`,
      409,
    );
  }

  const inseridos = await db
    .insert(pagamentos)
    .values({
      contratoId,
      data: entrada.data,
      valor: (entrada.valorCents / 100).toFixed(2),
      tipo: "RENOVACAO",
      observacao: entrada.observacao?.trim() || null,
    })
    .returning();

  const anteriores = await db
    .select({ ciclo: renovacoes.ciclo, novo: renovacoes.novoVencimento })
    .from(renovacoes)
    .where(eq(renovacoes.contratoId, contratoId))
    .orderBy(asc(renovacoes.ciclo));
  const ciclo = (anteriores[anteriores.length - 1]?.ciclo ?? 0) + 1;
  const vencimentoAnterior = c.vencimentoAtual;
  const novo = proximoVencimento(vencimentoAnterior, c.modalidade as Modalidade, c.diaReferencia);

  // A renovação interrompe o cálculo do atraso: a multa do ciclo atual é congelada
  // aqui e permanece no saldo devedor (interromper não significa apagar).
  const multaDoCiclo = calcularAtraso(
    vencimentoAnterior,
    [...datas, entrada.data],
    entrada.data,
    null,
    ultima.data,
  ).multa;
  const multaNova = multaAcumuladaCents + multaDoCiclo;

  await db.insert(renovacoes).values({
    contratoId,
    pagamentoId: inseridos[0].id,
    dataPagamento: entrada.data,
    valorPago: (entrada.valorCents / 100).toFixed(2),
    vencimentoAnterior,
    novoVencimento: novo,
    ciclo,
    multaAcumulada: (multaNova / 100).toFixed(2),
  });

  const sync = await sincronizarContrato(contratoId);
  return { pagamento: inseridos[0], novoVencimento: novo, ciclo, sincronizado: sync };
}

/** Quita o total em débito restante do contrato (total + multa de atraso). */
export async function quitarContrato(contratoId: number, entrada: MovimentoEntrada) {
  const rows = await db.select().from(contratos).where(eq(contratos.id, contratoId)).limit(1);
  const c = rows[0];
  if (!c) throw new HttpError("Contrato não encontrado.", 404);
  if (c.quitadoEm) throw new HttpError("Este contrato já está quitado.");
  if (!entrada.data || !/^\d{4}-\d{2}-\d{2}$/.test(entrada.data)) throw new HttpError("Informe uma data válida.");

  const pags = await db
    .select()
    .from(pagamentos)
    .where(eq(pagamentos.contratoId, contratoId))
    .orderBy(asc(pagamentos.data), asc(pagamentos.id));
  const recebido = pags.reduce((s, p) => s + toCents(p.valor), 0);
  const ultima = await ultimaRenovacaoDe(contratoId);
  const debito = debitoDe(
    c.vencimentoAtual,
    pags.map((p) => p.data),
    toCents(c.total),
    recebido,
    c.quitadoEm,
    ultima.multaAcumuladaCents,
    ultima.data,
  );
  const saldo = debito.saldoCents;
  if (saldo <= 0) throw new HttpError("Este contrato já está quitado.");
  const valor = entrada.valorCents > 0 ? entrada.valorCents : saldo;
  if (valor < saldo) {
    throw new HttpError(`Para quitar, o valor deve cobrir todo o total em débito (${fmtBRL(saldo)}).`);
  }

  const inseridos = await db
    .insert(pagamentos)
    .values({
      contratoId,
      data: entrada.data,
      valor: (valor / 100).toFixed(2),
      tipo: "QUITACAO",
      observacao: entrada.observacao?.trim() || null,
    })
    .returning();

  const sync = await sincronizarContrato(contratoId);
  return { pagamento: inseridos[0], sincronizado: sync };
}

/** Remove um pagamento (correção) e restaura a renovação vinculada, se houver. */
export async function removerPagamento(pagamentoId: number) {
  const rows = await db.select().from(pagamentos).where(eq(pagamentos.id, pagamentoId)).limit(1);
  const p = rows[0];
  if (!p) throw new HttpError("Pagamento não encontrado.", 404);
  const rents = await db.select().from(renovacoes).where(eq(renovacoes.pagamentoId, pagamentoId));
  await db.delete(pagamentos).where(eq(pagamentos.id, pagamentoId));
  if (rents.length) await db.delete(renovacoes).where(eq(renovacoes.pagamentoId, pagamentoId));
  const sync = await sincronizarContrato(p.contratoId, rents.length > 0);
  return { contratoId: p.contratoId, restauradaRenovacao: rents.length > 0, sincronizado: sync };
}
