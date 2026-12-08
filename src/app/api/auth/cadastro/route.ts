import { NextRequest } from "next/server";
import { eq, isNull, sql } from "drizzle-orm";
import { api, exigir, HttpError } from "@/lib/api";
import { db } from "@/db";
import { clientes, usuarios } from "@/db/schema";
import { hashSenha } from "@/lib/senha";
import { criarSessao } from "@/lib/auth";

export async function POST(req: NextRequest) {
  return api(async () => {
    const body = await req.json().catch(() => ({}));
    const nome = String(body.nome ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const senha = String(body.senha ?? "");

    exigir(nome.length >= 2 && nome.length <= 120, "Informe seu nome.");
    exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 190, "Informe um e-mail válido.");
    exigir(senha.length >= 8, "A senha precisa ter pelo menos 8 caracteres.");
    exigir(senha.length <= 200, "A senha é longa demais.");

    const existe = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email)).limit(1);
    if (existe.length) throw new HttpError("Já existe uma conta com este e-mail.", 409);

    const senhaHash = await hashSenha(senha);
    let criado;
    try {
      criado = (await db.insert(usuarios).values({ nome, email, senhaHash }).returning({ id: usuarios.id }))[0];
    } catch {
      throw new HttpError("Já existe uma conta com este e-mail.", 409);
    }

    // A primeira conta criada herda os dados que já existiam antes do login (clientes sem dono).
    const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(usuarios);
    if (total === 1) {
      await db.update(clientes).set({ usuarioId: criado.id }).where(isNull(clientes.usuarioId));
    }

    await criarSessao(criado.id);
    return { ok: true };
  });
}
