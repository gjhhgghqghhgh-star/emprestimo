import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { api, HttpError } from "@/lib/api";
import { db } from "@/db";
import { cadastrosArquivos, cadastrosPublicos, usuarios } from "@/db/schema";
import { supabaseAdmin, BUCKET_CADASTROS } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  return api(async () => {
    const body = await req.json().catch(() => ({}));
    const cadastroId = Number(body.cadastroId);
    if (!Number.isSafeInteger(cadastroId) || cadastroId <= 0) throw new HttpError("Cadastro inválido.");

    const emailDono = process.env.CADASTRO_ACCOUNT_EMAIL?.trim().toLowerCase();
    if (!emailDono) throw new HttpError("Link de cadastro não configurado para esta conta.", 503);
    const dono = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, emailDono)).limit(1);
    if (!dono[0]) throw new HttpError("Conta vinculada ao cadastro não encontrada.", 503);

    const rows = await db.select().from(cadastrosPublicos)
      .where(and(eq(cadastrosPublicos.id, cadastroId), eq(cadastrosPublicos.usuarioId, dono[0].id)))
      .limit(1);
    const cadastro = rows[0];
    if (!cadastro) throw new HttpError("Cadastro não encontrado.", 404);
    if (cadastro.status === "RECEBIDO") return { ok: true };

    const arquivos = await db.select().from(cadastrosArquivos)
      .where(eq(cadastrosArquivos.cadastroId, cadastroId));
    if (arquivos.length !== 5) throw new HttpError("Não foi possível validar todos os documentos enviados.", 409);

    const primeiro = arquivos[0].storagePath.split("/");
    const pasta = primeiro.slice(0, 3).join("/");
    const { data, error } = await supabaseAdmin().storage.from(BUCKET_CADASTROS).list(pasta, { limit: 20 });
    if (error) throw new HttpError("Não foi possível conferir os documentos enviados. Tente novamente.", 503);
    const nomes = new Set((data ?? []).map((item) => item.name));
    const completos = arquivos.every((f) => nomes.has(f.storagePath.split("/").pop() ?? ""));
    if (!completos) throw new HttpError("Ainda falta concluir o envio de um ou mais documentos.", 409);

    await db.update(cadastrosPublicos).set({ status: "RECEBIDO" })
      .where(and(eq(cadastrosPublicos.id, cadastroId), eq(cadastrosPublicos.usuarioId, dono[0].id)));
    return { ok: true };
  });
}
