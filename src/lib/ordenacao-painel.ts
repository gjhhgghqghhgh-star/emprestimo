import type { StatusContrato } from "@/lib/finance";
import type { ContratoVM } from "@/lib/tipos";

/**
 * Organização do painel de contratos.
 *
 * Ordem de prioridade (de cima para baixo):
 *   1. HOJE      – vencem hoje
 *   2. ATRASADO  – vencimento já passou
 *   3. RENOVADO  – já renovados e em dia
 *   4. EM ABERTO / ATIVO – em dia (aparecem só em "Todos")
 *   5. QUITADO   – por último
 */

export type FiltroPainel = "TODOS" | "HOJE" | "ATRASADO" | "RENOVADO" | "QUITADO";

export const FILTROS_PAINEL: { valor: FiltroPainel; rotulo: string }[] = [
  { valor: "TODOS", rotulo: "Todos" },
  { valor: "HOJE", rotulo: "Hoje" },
  { valor: "ATRASADO", rotulo: "Atrasados" },
  { valor: "RENOVADO", rotulo: "Renovados" },
  { valor: "QUITADO", rotulo: "Quitados" },
];

export const PRIORIDADE_STATUS: Record<StatusContrato, number> = {
  HOJE: 0,
  ATRASADO: 1,
  RENOVADO: 2,
  "EM ABERTO": 3,
  ATIVO: 4,
  QUITADO: 5,
};

function comparar(a: ContratoVM, b: ContratoVM): number {
  const pa = PRIORIDADE_STATUS[a.status];
  const pb = PRIORIDADE_STATUS[b.status];
  if (pa !== pb) return pa - pb;

  switch (a.status) {
    case "HOJE":
      // Maior valor a receber primeiro.
      return b.saldoCents - a.saldoCents;
    case "ATRASADO":
      // Mais dias de atraso primeiro; empate pelo maior saldo.
      return b.diasAtraso - a.diasAtraso || b.saldoCents - a.saldoCents;
    case "QUITADO":
      // Quitados mais recentes primeiro.
      return (b.quitadoEm ?? "").localeCompare(a.quitadoEm ?? "");
    default:
      // Renovados, em aberto e ativos: o que vence antes vem antes.
      return a.vencimentoAtual.localeCompare(b.vencimentoAtual) || b.saldoCents - a.saldoCents;
  }
}

/** Devolve uma cópia da lista na ordem de prioridade do painel. */
export function ordenarPainel(lista: ContratoVM[]): ContratoVM[] {
  return [...lista].sort(comparar);
}

/** Aplica o filtro escolhido ("TODOS" mantém tudo). A lista já deve estar ordenada. */
export function filtrarPainel(lista: ContratoVM[], filtro: FiltroPainel): ContratoVM[] {
  return filtro === "TODOS" ? lista : lista.filter((c) => c.status === filtro);
}

/** Quantidade de contratos por filtro, para mostrar nos botões. */
export function contarPainel(lista: ContratoVM[]): Record<FiltroPainel, number> {
  const n: Record<FiltroPainel, number> = { TODOS: lista.length, HOJE: 0, ATRASADO: 0, RENOVADO: 0, QUITADO: 0 };
  for (const c of lista) {
    if (c.status === "HOJE" || c.status === "ATRASADO" || c.status === "RENOVADO" || c.status === "QUITADO") {
      n[c.status] += 1;
    }
  }
  return n;
}
