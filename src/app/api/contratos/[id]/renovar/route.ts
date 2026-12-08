import { NextRequest } from "next/server";
import { api, exigir } from "@/lib/api";
import { hojeISO, toCents } from "@/lib/finance";
import { obterContrato } from "@/lib/queries";
import { exigirUsuario } from "@/lib/auth";
import { contratoDoUsuario } from "@/lib/posse";
import { renovarContrato } from "@/lib/movimentos";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    exigir(Number.isFinite(id), "Identificador inválido.");
    await contratoDoUsuario(id, uid);
    const body = await req.json().catch(() => ({}));
    const result = await renovarContrato(id, {
      data: String(body.data ?? ""),
      valorCents: toCents(body.valor),
      observacao: body.observacao ?? null,
    });
    const contrato = await obterContrato(id, uid, hojeISO());
    return {
      ok: true,
      novoVencimento: result.novoVencimento,
      ciclo: result.ciclo,
      contrato,
    };
  });
}
