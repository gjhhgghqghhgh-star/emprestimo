import { NextRequest } from "next/server";
import { api, exigir, HttpError } from "@/lib/api";
import { obterContrato } from "@/lib/queries";
import { removerPagamento } from "@/lib/movimentos";
import { exigirUsuario } from "@/lib/auth";
import { pagamentoDoUsuario } from "@/lib/posse";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const id = Number((await params).id);
    exigir(Number.isFinite(id), "Identificador inválido.");
    await pagamentoDoUsuario(id, uid);
    const result = await removerPagamento(id);
    const contrato = await obterContrato(result.contratoId, uid, hojeLocal());
    if (!contrato) throw new HttpError("Contrato não encontrado.", 404);
    return { ok: true, contrato };
  });
}

function hojeLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
