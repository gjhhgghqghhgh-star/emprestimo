import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { api, HttpError } from "@/lib/api";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { HASH_FALSO, verificarSenha } from "@/lib/senha";
import { criarSessao } from "@/lib/auth";
import { bloqueado, limparFalhas, registrarFalha } from "@/lib/limite";

export async function POST(req: NextRequest) {
  return api(async () => {
    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    const senha = String(body.senha ?? "");
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const chave = `${ip}|${email}`;

    if (bloqueado(chave)) {
      throw new HttpError("Muitas tentativas. Aguarde alguns minutos e tente de novo.", 429);
    }

    const rows = await db.select().from(usuarios).where(eq(usuarios.email, email)).limit(1);
    const u = rows[0];
    const ok = await verificarSenha(senha.slice(0, 200), u?.senhaHash ?? HASH_FALSO);
    if (!u || !ok) {
      registrarFalha(chave);
      throw new HttpError("E-mail ou senha incorretos.", 401);
    }

    limparFalhas(chave);
    await criarSessao(u.id);
    return { ok: true };
  });
}
