import { desc, eq, inArray } from "drizzle-orm";
import { api } from "@/lib/api";
import { db } from "@/db";
import { cadastrosArquivos, cadastrosPublicos } from "@/db/schema";
import { exigirUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(async () => {
    const uid = await exigirUsuario();
    const cadastros = await db.select().from(cadastrosPublicos)
      .where(eq(cadastrosPublicos.usuarioId, uid))
      .orderBy(desc(cadastrosPublicos.criadoEm));
    if (!cadastros.length) return { cadastros: [] };
    const arquivos = await db.select({
      id: cadastrosArquivos.id,
      cadastroId: cadastrosArquivos.cadastroId,
      tipo: cadastrosArquivos.tipo,
      nomeOriginal: cadastrosArquivos.nomeOriginal,
      mimeType: cadastrosArquivos.mimeType,
      tamanho: cadastrosArquivos.tamanho,
    }).from(cadastrosArquivos)
      .where(inArray(cadastrosArquivos.cadastroId, cadastros.map((c) => c.id)));
    return {
      cadastros: cadastros.map((c) => ({
        ...c,
        arquivos: arquivos.filter((f) => f.cadastroId === c.id),
      })),
    };
  });
}
