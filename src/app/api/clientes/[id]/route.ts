import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { api, HttpError } from "@/lib/api";
import { db } from "@/db";
import { clientes, contratos } from "@/db/schema";
import { listarContratos } from "@/lib/queries";
import { hojeISO } from "@/lib/finance";
import { exigirUsuario } from "@/lib/auth";
import { clienteDoUsuario } from "@/lib/posse";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    const cliente = await clienteDoUsuario(id, uid);
    const lista = (await listarContratos(uid, hojeISO())).filter((c) => c.clienteId === id);
    const abertos = lista.filter((c) => c.status !== "QUITADO");
    return {
      cliente,
      contratos: lista,
      resumo: {
        saldoDevedorCents: abertos.reduce((s, c) => s + Math.max(0, c.saldoCents), 0),
        emprestadoCents: lista.reduce((s, c) => s + c.capitalCents, 0),
        recebidoCents: lista.reduce((s, c) => s + c.recebidoCents, 0),
        qtdContratos: lista.length,
        qtdAbertos: abertos.length,
      },
    };
  });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    await clienteDoUsuario(id, uid);
    const body = await req.json().catch(() => ({}));
    const patch: Partial<typeof clientes.$inferInsert> = { atualizadoEm: new Date() };
    if (typeof body.nome === "string") {
      const nome = body.nome.trim();
      if (!nome) throw new HttpError("O nome não pode ficar vazio.");
      patch.nome = nome;
    }
    if ("telefone" in body) patch.telefone = String(body.telefone ?? "").trim() || null;
    if ("observacoes" in body) patch.observacoes = String(body.observacoes ?? "").trim() || null;
    const atualizados = await db.update(clientes).set(patch).where(and(eq(clientes.id, id), eq(clientes.usuarioId, uid))).returning();
    if (!atualizados.length) throw new HttpError("Cliente não encontrado.", 404);
    return { cliente: atualizados[0] };
  });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    await clienteDoUsuario(id, uid);
    const vinculados = await db
      .select({ id: contratos.id })
      .from(contratos)
      .where(eq(contratos.clienteId, id))
      .limit(1);
    if (vinculados.length) {
      throw new HttpError("Este cliente possui contratos. Exclua os contratos antes de removê-lo.", 409);
    }
    const removidos = await db.delete(clientes).where(and(eq(clientes.id, id), eq(clientes.usuarioId, uid))).returning();
    if (!removidos.length) throw new HttpError("Cliente não encontrado.", 404);
    return { ok: true };
  });
}
