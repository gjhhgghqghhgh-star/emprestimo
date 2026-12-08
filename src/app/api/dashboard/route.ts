import { api } from "@/lib/api";
import { contratosEmAtencao, listarContratos, resumoDashboard } from "@/lib/queries";
import { hojeISO } from "@/lib/finance";
import { exigirUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(async () => {
    const uid = await exigirUsuario();
    const hoje = hojeISO();
    const lista = await listarContratos(uid, hoje);
    return {
      resumo: resumoDashboard(lista),
      atencao: contratosEmAtencao(lista).slice(0, 25),
      hoje,
    };
  });
}
