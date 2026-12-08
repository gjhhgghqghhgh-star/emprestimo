import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { api, exigir, HttpError } from "@/lib/api";
import { db } from "@/db";
import { clientes, contratos, pagamentos } from "@/db/schema";
import { obterContrato } from "@/lib/queries";
import { exigirUsuario } from "@/lib/auth";
import { contratoDoUsuario } from "@/lib/posse";
import { calcularContrato, centsToDb, hojeISO, isValidISO, toCents, type Modalidade } from "@/lib/finance";
import { sincronizarContrato } from "@/lib/movimentos";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    exigir(Number.isFinite(id), "Identificador inválido.");
    const contrato = await obterContrato(id, uid, hojeISO());
    if (!contrato) throw new HttpError("Contrato não encontrado.", 404);
    return { contrato };
  });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    await contratoDoUsuario(id, uid);
    const rows = await db.select().from(contratos).where(eq(contratos.id, id)).limit(1);
    const atual = rows[0];
    if (!atual) throw new HttpError("Contrato não encontrado.", 404);

    const body = await req.json().catch(() => ({}));
    const patch: Partial<typeof contratos.$inferInsert> = { atualizadoEm: new Date() };

    if ("observacoes" in body) patch.observacoes = String(body.observacoes ?? "").trim() || null;

    if ("clienteId" in body) {
      const clienteId = Number(body.clienteId);
      exigir(Number.isFinite(clienteId) && clienteId > 0, "Selecione um cliente.");
      const achado = await db.select({ id: clientes.id }).from(clientes).where(and(eq(clientes.id, clienteId), eq(clientes.usuarioId, uid))).limit(1);
      exigir(achado.length, "Cliente não encontrado.");
      patch.clienteId = clienteId;
    }

    const movimentos = await db
      .select({ id: pagamentos.id })
      .from(pagamentos)
      .where(eq(pagamentos.contratoId, id))
      .limit(1);
    const temMovimento = movimentos.length > 0;

    const querFinanceiro =
      "dataEmprestimo" in body || "modalidade" in body || "capital" in body || "taxa" in body;

    if (querFinanceiro) {
      exigir(
        !temMovimento,
        "Este contrato já possui pagamentos. Por integridade financeira, somente cliente e observações podem ser alterados.",
      );
      const dataEmprestimo = String(body.dataEmprestimo ?? atual.dataEmprestimo);
      exigir(isValidISO(dataEmprestimo), "Informe a data do empréstimo.");
      const modalidade = String(body.modalidade ?? atual.modalidade);
      exigir(modalidade === "quinzenal" || modalidade === "mensal", "Modalidade inválida.");
      const capitalCents = toCents(body.capital ?? atual.capital);
      exigir(capitalCents > 0, "Informe o capital emprestado.");
      const taxa = Number(body.taxa ?? atual.taxaJuros);
      exigir(taxa === 40 || taxa === 50, "A taxa de juros deve ser 40% ou 50%.");

      const calc = calcularContrato(dataEmprestimo, modalidade as Modalidade, capitalCents, taxa);
      Object.assign(patch, {
        dataEmprestimo,
        modalidade,
        capital: centsToDb(capitalCents),
        taxaJuros: String(taxa),
        juros: centsToDb(calc.juros),
        total: centsToDb(calc.total),
        vencimentoOriginal: calc.vencimento,
        vencimentoAtual: calc.vencimento,
        diaReferencia: calc.diaReferencia,
      });
    }

    const atualizados = await db.update(contratos).set(patch).where(eq(contratos.id, id)).returning();
    if (!atualizados.length) throw new HttpError("Contrato não encontrado.", 404);

    await sincronizarContrato(id);
    const contrato = await obterContrato(id, uid, hojeISO());
    return { contrato };
  });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    await contratoDoUsuario(id, uid);
    const removidos = await db.delete(contratos).where(eq(contratos.id, id)).returning();
    if (!removidos.length) throw new HttpError("Contrato não encontrado.", 404);
    return { ok: true };
  });
}
