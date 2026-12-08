import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { clientes, contratos, pagamentos } from "@/db/schema";
import { HttpError } from "@/lib/api";

/** Garante que o contrato pertence ao usuário. Responde 404 (e não 403) para não revelar que o id existe. */
export async function contratoDoUsuario(contratoId: number, usuarioId: number) {
  if (!Number.isFinite(contratoId)) throw new HttpError("Identificador inválido.", 400);
  const rows = await db
    .select({ id: contratos.id })
    .from(contratos)
    .innerJoin(clientes, eq(clientes.id, contratos.clienteId))
    .where(and(eq(contratos.id, contratoId), eq(clientes.usuarioId, usuarioId)))
    .limit(1);
  if (!rows.length) throw new HttpError("Contrato não encontrado.", 404);
}

export async function clienteDoUsuario(clienteId: number, usuarioId: number) {
  if (!Number.isFinite(clienteId)) throw new HttpError("Identificador inválido.", 400);
  const rows = await db
    .select()
    .from(clientes)
    .where(and(eq(clientes.id, clienteId), eq(clientes.usuarioId, usuarioId)))
    .limit(1);
  if (!rows[0]) throw new HttpError("Cliente não encontrado.", 404);
  return rows[0];
}

export async function pagamentoDoUsuario(pagamentoId: number, usuarioId: number) {
  if (!Number.isFinite(pagamentoId)) throw new HttpError("Identificador inválido.", 400);
  const rows = await db
    .select({ id: pagamentos.id })
    .from(pagamentos)
    .innerJoin(contratos, eq(contratos.id, pagamentos.contratoId))
    .innerJoin(clientes, eq(clientes.id, contratos.clienteId))
    .where(and(eq(pagamentos.id, pagamentoId), eq(clientes.usuarioId, usuarioId)))
    .limit(1);
  if (!rows.length) throw new HttpError("Pagamento não encontrado.", 404);
}

export async function idsClientesDoUsuario(usuarioId: number): Promise<number[]> {
  const rows = await db.select({ id: clientes.id }).from(clientes).where(eq(clientes.usuarioId, usuarioId));
  return rows.map((r) => r.id);
}

export async function idsContratosDoUsuario(usuarioId: number): Promise<number[]> {
  const ids = await idsClientesDoUsuario(usuarioId);
  if (!ids.length) return [];
  const rows = await db.select({ id: contratos.id }).from(contratos).where(inArray(contratos.clienteId, ids));
  return rows.map((r) => r.id);
}
