import { api } from "@/lib/api";
import { encerrarSessao } from "@/lib/auth";

export async function POST() {
  return api(async () => {
    await encerrarSessao();
    return { ok: true };
  });
}
