import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { api, HttpError } from "@/lib/api";
import { db } from "@/db";
import { cadastrosArquivos, cadastrosPublicos, usuarios } from "@/db/schema";
import { supabaseAdmin, BUCKET_CADASTROS } from "@/lib/supabase-admin";

const TIPOS = ["comprovante", "rg_frente", "rg_verso", "foto_casa", "selfie_identidade"] as const;
type TipoArquivo = (typeof TIPOS)[number];
const MIME_POR_TIPO: Record<TipoArquivo, string[]> = {
  comprovante: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
  rg_frente: ["image/jpeg", "image/png", "image/webp"],
  rg_verso: ["image/jpeg", "image/png", "image/webp"],
  foto_casa: ["image/jpeg", "image/png", "image/webp"],
  selfie_identidade: ["image/jpeg", "image/png", "image/webp"],
};
const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_ARQUIVO = 10 * 1024 * 1024;
const MAX_TOTAL = 30 * 1024 * 1024;
const tentativas = new Map<string, { quantidade: number; reinicia: number }>();

function texto(v: unknown, max = 180): string {
  return String(v ?? "").trim().slice(0, max);
}
function obrigatorio(v: unknown, rotulo: string, max = 180): string {
  const valor = texto(v, max);
  if (!valor) throw new HttpError(`Informe ${rotulo}.`);
  return valor;
}
function validarTelefone(v: unknown, rotulo: string): string {
  const valor = obrigatorio(v, rotulo, 40);
  if (valor.replace(/\D/g, "").length < 10) throw new HttpError(`Informe um telefone válido para ${rotulo.toLowerCase()}.`);
  return valor;
}
function nomeSeguro(v: unknown): string {
  return texto(v, 180).replace(/[^\p{L}\p{N}._ -]/gu, "_") || "arquivo";
}

export async function POST(req: NextRequest) {
  return api(async () => {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "desconhecido";
    const agora = Date.now();
    const tentativa = tentativas.get(ip);
    if (tentativa && agora < tentativa.reinicia && tentativa.quantidade >= 5) {
      throw new HttpError("Muitas tentativas de cadastro. Aguarde uma hora e tente novamente.", 429);
    }
    if (!tentativa || agora >= tentativa.reinicia) tentativas.set(ip, { quantidade: 1, reinicia: agora + 60 * 60 * 1000 });
    else tentativa.quantidade += 1;

    const body = await req.json().catch(() => ({}));
    if (texto(body.website, 200)) return { ok: true, ignorado: true };

    if (body.consentimento !== true) throw new HttpError("É necessário confirmar a leitura do aviso de privacidade.");
    const nome = obrigatorio(body.nome, "seu nome completo", 160);
    const telefone = validarTelefone(body.telefone, "seu telefone");
    const cep = obrigatorio(body.cep, "o CEP", 12);
    const logradouro = obrigatorio(body.logradouro, "o endereço", 180);
    const numero = obrigatorio(body.numero, "o número", 30);
    const bairro = obrigatorio(body.bairro, "o bairro", 100);
    const cidade = obrigatorio(body.cidade, "a cidade", 100);
    const uf = obrigatorio(body.uf, "o estado", 2).toUpperCase();
    if (!/^[A-Z]{2}$/.test(uf)) throw new HttpError("Informe uma UF válida com duas letras.");
    const familiar1Nome = obrigatorio(body.familiar1Nome, "o nome do primeiro familiar", 160);
    const familiar1Telefone = validarTelefone(body.familiar1Telefone, "o primeiro familiar");
    const familiar2Nome = obrigatorio(body.familiar2Nome, "o nome do segundo familiar", 160);
    const familiar2Telefone = validarTelefone(body.familiar2Telefone, "o segundo familiar");

    const arquivos = Array.isArray(body.arquivos) ? body.arquivos : [];
    if (arquivos.length !== TIPOS.length) throw new HttpError("Envie os cinco documentos solicitados.");
    const vistos = new Set<string>();
    let total = 0;
    type DescricaoArquivo = { tipo: TipoArquivo; mimeType: string; tamanho: number; nomeOriginal: string };
    const descricoes: DescricaoArquivo[] = arquivos.map((item: Record<string, unknown>): DescricaoArquivo => {
      if (!item || typeof item !== "object") throw new HttpError("A lista de documentos contém itens inválidos.");
      const tipo = texto(item.tipo, 32) as TipoArquivo;
      const mimeType = texto(item.mimeType, 80);
      const tamanho = Number(item.tamanho);
      if (!TIPOS.includes(tipo) || vistos.has(tipo)) throw new HttpError("A lista de documentos contém itens inválidos.");
      vistos.add(tipo);
      if (!MIME_POR_TIPO[tipo].includes(mimeType)) throw new HttpError("Formato de arquivo não permitido.");
      if (!Number.isInteger(tamanho) || tamanho <= 0 || tamanho > MAX_ARQUIVO) {
        throw new HttpError("Cada arquivo deve ter no máximo 10 MB.");
      }
      total += tamanho;
      return { tipo, mimeType, tamanho, nomeOriginal: nomeSeguro(item.nome) };
    });
    if (TIPOS.some((tipo) => !vistos.has(tipo))) throw new HttpError("Faltam documentos obrigatórios.");
    if (total > MAX_TOTAL) throw new HttpError("O tamanho total dos documentos não pode ultrapassar 30 MB.");

    const emailDono = process.env.CADASTRO_ACCOUNT_EMAIL?.trim().toLowerCase();
    if (!emailDono) throw new HttpError("O link de cadastro ainda não foi configurado para esta conta.", 503);
    const dono = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, emailDono)).limit(1);
    if (!dono[0]) throw new HttpError("A conta vinculada ao cadastro não foi encontrada.", 503);

    const batch = randomUUID();
    const registrosArquivos = descricoes.map((f: DescricaoArquivo) => ({
      ...f,
      storagePath: `cadastros/${dono[0].id}/${batch}/${f.tipo}-${randomUUID()}.${EXT[f.mimeType]}`,
    }));

    const cadastro = await db.transaction(async (tx) => {
      const [novo] = await tx.insert(cadastrosPublicos).values({
        usuarioId: dono[0].id,
        nome,
        telefone,
        cep,
        logradouro,
        numero,
        complemento: texto(body.complemento, 100) || null,
        bairro,
        cidade,
        uf,
        familiar1Nome,
        familiar1Telefone,
        familiar1Parentesco: texto(body.familiar1Parentesco, 60) || null,
        familiar2Nome,
        familiar2Telefone,
        familiar2Parentesco: texto(body.familiar2Parentesco, 60) || null,
        status: "PENDENTE",
        consentimentoEm: new Date(),
      }).returning({ id: cadastrosPublicos.id });
      await tx.insert(cadastrosArquivos).values(
        registrosArquivos.map((f: DescricaoArquivo & { storagePath: string }) => ({ ...f, cadastroId: novo.id })),
      );
      return novo;
    });

    try {
      const storage = supabaseAdmin().storage.from(BUCKET_CADASTROS);
      const uploads = await Promise.all(registrosArquivos.map(async (f: DescricaoArquivo & { storagePath: string }) => {
        const { data, error } = await storage.createSignedUploadUrl(f.storagePath, { upsert: false });
        if (error || !data) throw new Error(error?.message ?? "Não foi possível preparar o envio dos documentos.");
        return { tipo: f.tipo, path: data.path, token: data.token };
      }));
      return { ok: true, cadastroId: cadastro.id, uploads };
    } catch (error) {
      await db.delete(cadastrosPublicos).where(eq(cadastrosPublicos.id, cadastro.id));
      throw new HttpError(error instanceof Error ? error.message : "Falha ao preparar o envio dos documentos.", 503);
    }
  });
}
