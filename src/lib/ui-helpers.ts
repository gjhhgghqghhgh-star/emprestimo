"use client";

export { fmtBRL as fmtBRLFallback } from "@/lib/finance";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    window.location.href = "/login";
  }
  if (!res.ok) throw new Error((data as { erro?: string })?.erro || "Erro na requisição.");
  return data as T;
}
