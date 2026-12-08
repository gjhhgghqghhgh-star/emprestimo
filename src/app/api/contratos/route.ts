import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { api, exigir, HttpError } from "@/lib/api";
import { db } from "@/db";
import { clientes, contratos } from "@/db/schema";
import { exigirUsuario } from "@/lib/auth";
import { listarContratos } from "@/lib/queries";
import { calcularContrato, centsToDb, hojeISO, isValidISO, toCents, type Modalidade } from "@/lib/finance";

export async function GET(req: NextRequest) {
  return api(async () => {
    const uid = await exigirUsuario();
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim().toLowerCase() ?? "";
    const status = sp.get("status")?.trim() ?? "";
    const modalidade = sp.get("modalidade")?.trim() ?? "";
    let lista = await listarContratos(uid, hojeISO());
    if (q) lista = lista.filter((c) => c.clienteNome.toLowerCase().includes(q) || String(c.id).includes(q));
    if (status) lista = lista.filter((c) => c.status === status);
    if (modalidade) lista = lista.filter((c) => c.modalidade === modalidade);
    return { contratos: lista };
  });
}

export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await exigirUsuario();
    const body = await req.json().catch(() => ({}));

    const dataEmprestimo = String(body.dataEmprestimo ?? "");
    exigir(isValidISO(dataEmprestimo), "Informe a data do empréstimo.");

    const modalidade = String(body.modalidade ?? "");
    exigir(modalidade === "quinzenal" || modalidade === "mensal", "Modalidade inválida.");

    const capitalCents = toCents(body.capital);
    exigir(capitalCents > 0, "Informe o capital emprestado.");

    const taxa = Number(body.taxa);
    exigir(taxa === 40 || taxa === 50, "A taxa de juros deve ser 40% ou 50%.");

    // Cliente: usa o informado ou cadastra um novo com o mesmo nome.
    let clienteId = Number(body.clienteId) || 0;
    if (!clienteId) {
      const nome = String(body.clienteNome ?? "").trim();
      exigir(nome, "Selecione ou cadastre um cliente.");
      const existentes = await db.select().from(clientes).where(eq(clientes.usuarioId, uid)).orderBy(clientes.nome);
      const encontrado = existentes.find((c) => c.nome.toLowerCase() === nome.toLowerCase());
      if (encontrado) {
        clienteId = encontrado.id;
      } else {
        const criados = await db
          .insert(clientes)
          .values({ usuarioId: uid, nome, telefone: String(body.telefone ?? "").trim() || null })
          .returning();
        clienteId = criados[0].id;
      }
    } else {
      const achado = await db.select({ id: clientes.id }).from(clientes).where(and(eq(clientes.id, clienteId), eq(clientes.usuarioId, uid))).limit(1);
      exigir(achado.length, "Cliente não encontrado.");
    }

    const calc = calcularContrato(dataEmprestimo, modalidade as Modalidade, capitalCents, taxa);
    const inseridos = await db
      .insert(contratos)
      .values({
        clienteId,
        dataEmprestimo,
        modalidade,
        capital: centsToDb(capitalCents),
        taxaJuros: String(taxa),
        juros: centsToDb(calc.juros),
        total: centsToDb(calc.total),
        vencimentoOriginal: calc.vencimento,
        vencimentoAtual: calc.vencimento,
        diaReferencia: calc.diaReferencia,
        observacoes: String(body.observacoes ?? "").trim() || null,
      })
      .returning();

    const lista = await listarContratos(uid, hojeISO());
    const novo = lista.find((c) => c.id === inseridos[0].id) ?? null;
    if (!novo) throw new HttpError("Falha ao criar o contrato.", 500);
    return { contrato: novo };
  });
}
