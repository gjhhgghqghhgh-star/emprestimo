import { cache } from "react";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessoes, usuarios } from "@/db/schema";
import { HttpError } from "@/lib/api";
import { sha256Hex } from "@/lib/senha";

export const COOKIE_SESSAO = "sessao";
const DURACAO_MS = 1000 * 60 * 60 * 24 * 30; // 30 dias

export interface UsuarioSessao {
  id: number;
  nome: string;
  email: string;
}

export async function criarSessao(usuarioId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiraEm = new Date(Date.now() + DURACAO_MS);
  await db.insert(sessoes).values({ tokenHash: sha256Hex(token), usuarioId, expiraEm });
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "1",
    path: "/",
    expires: expiraEm,
  });
}

/** Usuário da sessão atual, ou null. Memoizado por requisição. */
export const obterUsuario = cache(async (): Promise<UsuarioSessao | null> => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token) return null;
  const rows = await db
    .select({ id: usuarios.id, nome: usuarios.nome, email: usuarios.email })
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(and(eq(sessoes.tokenHash, sha256Hex(token)), gt(sessoes.expiraEm, new Date())))
    .limit(1);
  return rows[0] ?? null;
});

/** Para rotas de API: devolve o id do usuário logado ou responde 401. */
export async function exigirUsuario(): Promise<number> {
  const u = await obterUsuario();
  if (!u) throw new HttpError("Sessão expirada. Entre novamente.", 401);
  return u.id;
}

export async function encerrarSessao() {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) await db.delete(sessoes).where(eq(sessoes.tokenHash, sha256Hex(token)));
  jar.delete(COOKIE_SESSAO);
}
