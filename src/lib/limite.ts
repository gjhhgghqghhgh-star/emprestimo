/** Limitador simples em memória contra tentativas de senha em sequência (por e-mail + IP). */
const JANELA_MS = 15 * 60 * 1000;
const MAX_FALHAS = 8;
const falhas = new Map<string, { n: number; ate: number }>();

export function bloqueado(chave: string): boolean {
  const f = falhas.get(chave);
  if (!f) return false;
  if (Date.now() > f.ate) {
    falhas.delete(chave);
    return false;
  }
  return f.n >= MAX_FALHAS;
}

export function registrarFalha(chave: string) {
  const f = falhas.get(chave);
  if (!f || Date.now() > f.ate) falhas.set(chave, { n: 1, ate: Date.now() + JANELA_MS });
  else f.n += 1;
}

export function limparFalhas(chave: string) {
  falhas.delete(chave);
}
