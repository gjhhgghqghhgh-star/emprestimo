import { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { db } from "@/db";
import { clientes, contratos } from "@/db/schema";
import { listarContratos } from "@/lib/queries";
import { eq, sql } from "drizzle-orm";
import { hojeISO } from "@/lib/finance";
import { exigirUsuario } from "@/lib/auth";

export async function GET(req: NextRequest) {
  return api(async () => {
    const uid = await exigirUsuario();
    const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    const linhas = await db
      .select({
        id: clientes.id,
        nome: clientes.nome,
        telefone: clientes.telefone,
        observacoes: clientes.observacoes,
        criadoEm: clientes.criadoEm,
        qtdContratos: sql<number>`count(${contratos.id})::int`,
      })
      .from(clientes)
      .leftJoin(contratos, eq(contratos.clienteId, clientes.id))
      .where(eq(clientes.usuarioId, uid))
      .groupBy(clientes.id)
      .orderBy(clientes.nome);

    const filtro = q.toLowerCase();
    const visiveis = filtro
      ? linhas.filter(
          (c) => c.nome.toLowerCase().includes(filtro) || (c.telefone ?? "").includes(filtro),
        )
      : linhas;

    const lista = await listarContratos(uid, hojeISO());
    const porCliente = new Map<number, { saldo: number; abertos: number; recebido: number }>();
    for (const c of lista) {
      const acc = porCliente.get(c.clienteId) ?? { saldo: 0, abertos: 0, recebido: 0 };
      acc.recebido += c.recebidoCents;
      if (c.status !== "QUITADO") {
        acc.saldo += Math.max(0, c.saldoCents);
        acc.abertos += 1;
      }
      porCliente.set(c.clienteId, acc);
    }

    return {
      clientes: visiveis.map((c) => ({
        ...c,
        saldoDevedorCents: porCliente.get(c.id)?.saldo ?? 0,
        recebidoCents: porCliente.get(c.id)?.recebido ?? 0,
        contratosAbertos: porCliente.get(c.id)?.abertos ?? 0,
      })),
    };
  });
}

export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await exigirUsuario();
    const body = await req.json().catch(() => ({}));
    const nome = String(body.nome ?? "").trim();
    if (!nome) throw new Error("Informe o nome do cliente.");
    const telefone = String(body.telefone ?? "").trim() || null;
    const observacoes = String(body.observacoes ?? "").trim() || null;
    const inseridos = await db
      .insert(clientes)
      .values({ usuarioId: uid, nome, telefone, observacoes })
      .returning();
    return { cliente: inseridos[0] };
  });
}
