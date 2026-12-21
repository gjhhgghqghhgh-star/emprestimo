import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { api, HttpError } from "@/lib/api";
import { db } from "@/db";
import { cadastrosArquivos, cadastrosPublicos } from "@/db/schema";
import { exigirUsuario } from "@/lib/auth";
import { supabaseAdmin, BUCKET_CADASTROS } from "@/lib/supabase-admin";

type Params = { params: Promise<{ id: string; arquivoId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  return api(async () => {
    const uid = await exigirUsuario();
    const { id, arquivoId } = await params;
    const cadastroId = Number(id);
    const fileId = Number(arquivoId);
    if (!Number.isSafeInteger(cadastroId) || !Number.isSafeInteger(fileId)) throw new HttpError("Documento não encontrado.", 404);

    const rows = await db.select({
      storagePath: cadastrosArquivos.storagePath,
      nomeOriginal: cadastrosArquivos.nomeOriginal,
    }).from(cadastrosArquivos)
      .innerJoin(cadastrosPublicos, eq(cadastrosPublicos.id, cadastrosArquivos.cadastroId))
      .where(and(
        eq(cadastrosArquivos.id, fileId),
        eq(cadastrosArquivos.cadastroId, cadastroId),
        eq(cadastrosPublicos.usuarioId, uid),
      )).limit(1);
    if (!rows[0]) throw new HttpError("Documento não encontrado.", 404);

    const { data, error } = await supabaseAdmin().storage.from(BUCKET_CADASTROS)
      .createSignedUrl(rows[0].storagePath, 60, { download: rows[0].nomeOriginal });
    if (error || !data?.signedUrl) throw new HttpError("Não foi possível abrir o documento.", 503);
    return NextResponse.redirect(data.signedUrl, {
      headers: { "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" },
    });
  });
}
