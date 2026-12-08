import { NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { api } from "@/lib/api";
import { exigirUsuario } from "@/lib/auth";
import { idsClientesDoUsuario, idsContratosDoUsuario } from "@/lib/posse";
import { db } from "@/db";
import { clientes, contratos, pagamentos, renovacoes } from "@/db/schema";

export async function GET() {
  return api(async () => {
    const uid = await exigirUsuario();
    const idsCli = await idsClientesDoUsuario(uid);
    const idsCon = await idsContratosDoUsuario(uid);
    const [cls, cts, pgs, rns] = await Promise.all([
      idsCli.length ? db.select().from(clientes).where(inArray(clientes.id, idsCli)) : [],
      idsCli.length ? db.select().from(contratos).where(inArray(contratos.clienteId, idsCli)) : [],
      idsCon.length ? db.select().from(pagamentos).where(inArray(pagamentos.contratoId, idsCon)) : [],
      idsCon.length ? db.select().from(renovacoes).where(inArray(renovacoes.contratoId, idsCon)) : [],
    ]);
    const payload = {
      versao: 1,
      geradoEm: new Date().toISOString(),
      aplicacao: "Controle de Empréstimos",
      tabelas: { clientes: cls, contratos: cts, pagamentos: pgs, renovacoes: rns },
    };
    const corpo = JSON.stringify(payload, null, 2);
    const nome = `backup-emprestimos-${new Date().toISOString().slice(0, 10)}.json`;
    return new NextResponse(corpo, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nome}"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
