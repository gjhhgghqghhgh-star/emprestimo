import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";

/**
 * Hash de senha com scrypt (nativo do Node, sem dependências).
 * Formato guardado no banco: scrypt$N$r$p$salt(base64)$hash(base64)
 * O salt é aleatório por senha, então duas senhas iguais geram hashes diferentes.
 */
const N = 16384;
const R = 8;
const P = 1;
const TAM = 64;

function derivar(senha: string, salt: Buffer, n: number, r: number, p: number, tam: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(senha.normalize("NFKC"), salt, tam, { N: n, r, p, maxmem: 128 * n * r * 2 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivar(senha, salt, N, R, P, TAM);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verificarSenha(senha: string, guardado: string): Promise<boolean> {
  const partes = guardado.split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = partes;
  const esperado = Buffer.from(hashB64, "base64");
  try {
    const key = await derivar(senha, Buffer.from(saltB64, "base64"), Number(n), Number(r), Number(p), esperado.length);
    return key.length === esperado.length && timingSafeEqual(key, esperado);
  } catch {
    return false;
  }
}

/** Hash usado quando o e-mail não existe, para que o tempo de resposta não revele quais e-mails têm conta. */
export const HASH_FALSO =
  "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(TAM).toString("base64");

export function sha256Hex(texto: string): string {
  return createHash("sha256").update(texto).digest("hex");
}
