import { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { ordenarPainel } from "@/lib/ordenacao-painel";
import { contratosEmAtencao, listarContratos, resumoDashboard } from "@/lib/queries";
import { hojeISO } from "@/lib/finance";
import { exigirUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return api(async () => {
    const uid = await exigirUsuario();
    const hoje = hojeISO();
    const lista = await listarContratos(uid, hoje);
    // A lista completa só vai quando o painel pede (?lista=1): o menu lateral atualiza o saldo
    // a cada minuto e não precisa dela.
    const completa = req.nextUrl.searchParams.get("lista") === "1";
    return {
      resumo: resumoDashboard(lista),
      atencao: contratosEmAtencao(lista).slice(0, 25),
      ...(completa ? { contratos: ordenarPainel(lista) } : {}),
      hoje,
    };
  });
}
