import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { api } from "@/lib/api";
import { db } from "@/db";
import { clientes, contratos, pagamentos } from "@/db/schema";
import { exigirUsuario } from "@/lib/auth";
import { fmtData, hojeISO, toCents } from "@/lib/finance";

export async function GET(req: NextRequest) {
  return api(async () => {
    const uid = await exigirUsuario();
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim().toLowerCase() ?? "";
    const de = sp.get("de")?.trim() ?? "";
    const ate = sp.get("ate")?.trim() ?? "";
    const contratoId = Number(sp.get("contratoId") ?? 0);

    const linhas = await db
      .select({
        id: pagamentos.id,
        contratoId: pagamentos.contratoId,
        data: pagamentos.data,
        valor: pagamentos.valor,
        tipo: pagamentos.tipo,
        observacao: pagamentos.observacao,
        criadoEm: pagamentos.criadoEm,
        clienteId: contratos.clienteId,
        clienteNome: clientes.nome,
        capital: contratos.capital,
        total: contratos.total,
        quitadoEm: contratos.quitadoEm,
      })
      .from(pagamentos)
      .innerJoin(contratos, eq(pagamentos.contratoId, contratos.id))
      .innerJoin(clientes, eq(contratos.clienteId, clientes.id))
      .where(eq(clientes.usuarioId, uid))
      .orderBy(desc(pagamentos.data), desc(pagamentos.id));

    const itens = linhas
      .filter((l) => (contratoId ? l.contratoId === contratoId : true))
      .filter((l) => (de ? l.data >= de : true))
      .filter((l) => (ate ? l.data <= ate : true))
      .filter((l) =>
        q
          ? l.clienteNome.toLowerCase().includes(q) || String(l.contratoId).includes(q)
          : true,
      )
      .map((l) => ({
        ...l,
        valorCents: toCents(l.valor),
        capitalCents: toCents(l.capital),
        totalCents: toCents(l.total),
        dataBR: fmtData(l.data),
      }));

    const totalCents = itens.reduce((s, i) => s + i.valorCents, 0);
    return { pagamentos: itens, totalCents, hoje: hojeISO() };
  });
}
