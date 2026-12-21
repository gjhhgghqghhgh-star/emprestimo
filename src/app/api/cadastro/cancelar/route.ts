import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { api, HttpError } from "@/lib/api";
import { db } from "@/db";
import { cadastrosArquivos, cadastrosPublicos, usuarios } from "@/db/schema";
import { supabaseAdmin, BUCKET_CADASTROS } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  return api(async () => {
    const body = await req.json().catch(() => ({}));
    const id = Number(body.cadastroId);
    if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError("Cadastro inválido.");
    const email = process.env.CADASTRO_OWNER_EMAIL?.trim().toLowerCase();
    if (!email) throw new HttpError("Cadastro público não configurado.", 503);
    const dono = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email)).limit(1);
    if (!dono[0]) throw new HttpError("Conta responsável não encontrada.", 503);
    const cadastro = await db.select({ id: cadastrosPublicos.id }).from(cadastrosPublicos)
      .where(and(eq(cadastrosPublicos.id, id), eq(cadastrosPublicos.usuarioId, dono[0].id)))
      .limit(1);
    if (!cadastro.length) return { ok: true };
    const arquivos = await db.select({ storagePath: cadastrosArquivos.storagePath }).from(cadastrosArquivos)
      .where(eq(cadastrosArquivos.cadastroId, id));
    if (arquivos.length) {
      await supabaseAdmin().storage.from(BUCKET_CADASTROS).remove(arquivos.map((f) => f.storagePath));
    }
    await db.delete(cadastrosPublicos).where(and(eq(cadastrosPublicos.id, id), eq(cadastrosPublicos.usuarioId, dono[0].id)));
    return { ok: true };
  });
}
