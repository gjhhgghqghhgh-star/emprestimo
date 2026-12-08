import { NextResponse } from "next/server";

export class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Envelopa uma rota: trata erros de forma consistente e serializa a resposta.
 */
export async function api<T>(fn: () => Promise<T>): Promise<Response> {
  try {
    const data = await fn();
    if (data instanceof Response) return data;
    return NextResponse.json(data ?? { ok: true });
  } catch (e) {
    if (e instanceof HttpError) {
      return NextResponse.json({ erro: e.message }, { status: e.status });
    }
    const msg = e instanceof Error ? e.message : "Erro interno.";
    return NextResponse.json({ erro: msg }, { status: 500 });
  }
}

export function exigir(cond: unknown, message: string): asserts cond {
  if (!cond) throw new HttpError(message);
}
