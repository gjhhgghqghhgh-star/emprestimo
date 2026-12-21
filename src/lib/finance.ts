/**
 * Regras financeiras do sistema — espelham a planilha de controle de empréstimos.
 * Todo cálculo monetário é feito em centavos (inteiros) para evitar erros de ponto flutuante.
 */

export type Modalidade = "quinzenal" | "mensal";
export type StatusContrato =
  | "ATIVO"
  | "EM ABERTO"
  | "HOJE"
  | "ATRASADO"
  | "RENOVADO"
  | "QUITADO";

/** Juros por dia de atraso: R$ 20,00 */
export const JURO_ATRASO_DIA_CENTS = 2000;
/** Taxas de juros contratadas aceitas */
export const TAXAS = [40, 50] as const;
/** Prazo quinzenal: 15 dias por ciclo */
export const DIAS_CICLO = 15;

/* ------------------------------------------------------------------ */
/* Datas (ISO AAAA-MM-DD, sempre em UTC para evitar deslocamentos)     */
/* ------------------------------------------------------------------ */

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function toISO(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isValidISO(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(parseISO(v).getTime());
}

/** Data de hoje (fuso local do servidor/navegador) em ISO. */
export function hojeISO(agora: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("year")}-${v("month")}-${v("day")}`;
}

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

/** Diferença em dias: `ate` - `de` (positivo se `ate` for depois). */
export function diffDays(de: string, ate: string): number {
  const ms = parseISO(ate).getTime() - parseISO(de).getTime();
  return Math.round(ms / 86400000);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Avança um ciclo mensal preservando o dia de referência.
 * Quando o mês de destino não tem o dia (ex.: dia 31 em fevereiro), usa o último dia do mês.
 */
export function addMeses(iso: string, meses: number, diaReferencia: number): string {
  const base = parseISO(iso);
  const totalMonths = base.getUTCFullYear() * 12 + base.getUTCMonth() + meses;
  const year = Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12;
  const dia = Math.min(Math.max(1, diaReferencia), daysInMonth(year, month));
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Data de vencimento do primeiro ciclo (a partir da data do empréstimo). */
export function primeiroVencimento(dataEmprestimo: string, modalidade: Modalidade): { vencimento: string; diaReferencia: number } {
  const dia = parseISO(dataEmprestimo).getUTCDate();
  if (modalidade === "quinzenal") {
    return { vencimento: addDays(dataEmprestimo, DIAS_CICLO), diaReferencia: dia };
  }
  return { vencimento: addMeses(dataEmprestimo, 1, dia), diaReferencia: dia };
}

/**
 * Próximo vencimento após uma renovação.
 * Parte sempre do vencimento atual, nunca da data do pagamento: os dias de atraso
 * geram multa, mas não são somados ao novo vencimento.
 * Quinzenal: vencimento atual + 15 dias.
 * Mensal: um mês depois, no dia de referência do contrato (ou no último dia do mês).
 */
export function proximoVencimento(
  vencimentoAtual: string,
  modalidade: Modalidade,
  diaReferencia: number,
): string {
  if (modalidade === "quinzenal") return addDays(vencimentoAtual, DIAS_CICLO);
  return addMeses(vencimentoAtual, 1, diaReferencia);
}

/* ------------------------------------------------------------------ */
/* Dinheiro                                                            */
/* ------------------------------------------------------------------ */

/** Converte "1.234,56", "1234.56" ou 1234.5 em centavos. */
export function toCents(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? Math.round(value * 100) : 0;
  if (typeof value !== "string") return 0;
  const s = value.trim().replace(/[R$\s%]/g, "");
  if (!s) return 0;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let normalized: string;
  if (lastComma > lastDot) {
    // formato brasileiro: 1.234,56
    normalized = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    // formato inglês: 1,234.56
    normalized = s.replace(/,/g, "");
  } else {
    normalized = s.replace(",", ".");
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Converte um valor em reais (string ou número) para centavos de forma tolerante. */
export function paraNumero(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return 0;
  const s = value.trim().replace(/[R$\s]/g, "");
  if (!s) return 0;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let normalized: string;
  if (lastComma > lastDot) normalized = s.replace(/\./g, "").replace(",", ".");
  else if (lastDot > lastComma) normalized = s.replace(/,/g, "");
  else normalized = s.replace(",", ".");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

/** Centavos → string decimal para gravar no banco ("1234.56"). */
export function centsToDb(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Centavos → "R$ 1.234,56" */
export function fmtBRL(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const inteiro = Math.floor(abs / 100);
  const dec = String(abs % 100).padStart(2, "0");
  const grupos = String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "-" : ""}R$ ${grupos},${dec}`;
}

/** Centavos → "1.234,56" (sem símbolo, para campos de formulário) */
export function fmtNum(cents: number): string {
  return fmtBRL(cents).replace("R$ ", "").replace("-", "");
}

/**
 * Multa total do contrato = multa congelada em renovações anteriores
 * (o cálculo é interrompido, não apagado) + multa corrente do ciclo atual.
 */
export function calcularMulta(
  vencimento: string,
  datasPagamento: string[],
  hoje: string,
  quitadoEm: string | null,
  multaAcumuladaCents = 0,
  ultimaRenovacao: string | null = null,
): number {
  return (
    multaAcumuladaCents +
    calcularAtraso(vencimento, datasPagamento, hoje, quitadoEm, ultimaRenovacao).multa
  );
}

/** Centavos → "1234.56" (valor puro, para inputs) */
export function fmtInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** DD/MM/AAAA */
export function fmtData(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
}

/* ------------------------------------------------------------------ */
/* Cálculo de contrato                                                 */
/* ------------------------------------------------------------------ */

export interface CalculoContrato {
  juros: number;
  total: number;
  vencimento: string;
  diaReferencia: number;
}

export function calcularContrato(
  dataEmprestimo: string,
  modalidade: Modalidade,
  capitalCents: number,
  taxa: number,
): CalculoContrato {
  const juros = Math.round((capitalCents * taxa) / 100);
  const total = capitalCents + juros;
  const { vencimento, diaReferencia } = primeiroVencimento(dataEmprestimo, modalidade);
  return { juros, total, vencimento, diaReferencia };
}

/**
 * Atraso: R$ 20 por dia — e a multa entra no saldo devedor.
 *
 * O cálculo é interrompido quando existe pagamento registrado: a contagem vai do
 * vencimento até a data do último pagamento feito depois do vencimento. Quando não
 * há pagamento posterior ao vencimento, a contagem segue até hoje.
 *
 * Contrato quitado (`quitadoEm`): a multa congela na data da quitação, para o saldo
 * não voltar a crescer depois de liquidado.
 *
 * Renovação paga com atraso maior que um ciclo (`ultimaRenovacao`): o novo vencimento
 * já nasce vencido, mas os dias até a data da renovação já entraram na multa congelada.
 * A contagem começa então na data da renovação, para não cobrar o mesmo dia duas vezes.
 */
export function calcularAtraso(
  vencimento: string,
  datasPagamento: string[],
  hoje: string,
  quitadoEm: string | null = null,
  ultimaRenovacao: string | null = null,
): { dias: number; multa: number; fim: string | null } {
  const inicio = ultimaRenovacao && ultimaRenovacao > vencimento ? ultimaRenovacao : vencimento;
  if (quitadoEm) {
    const dias = Math.max(0, diffDays(inicio, quitadoEm));
    return { dias, multa: dias * JURO_ATRASO_DIA_CENTS, fim: dias > 0 ? quitadoEm : null };
  }
  const pagos = datasPagamento.filter(Boolean).sort();
  const posteriores = pagos.filter((d) => diffDays(inicio, d) > 0);
  if (posteriores.length) {
    const fim = posteriores[posteriores.length - 1];
    const dias = Math.max(0, diffDays(inicio, fim));
    return { dias, multa: dias * JURO_ATRASO_DIA_CENTS, fim };
  }
  const dias = Math.max(0, diffDays(inicio, hoje));
  return { dias, multa: dias * JURO_ATRASO_DIA_CENTS, fim: dias > 0 ? hoje : null };
}

export interface ContratoCalculado {
  vencimentoAtual: string;
  /** Total em débito = total do contrato + multa de atraso − valor já recebido. */
  saldoCents: number;
  recebidoCents: number;
  quitadoEm: string | null;
  renovacoes: number;
}

/**
 * Situação do contrato:
 * QUITADO  → saldo zerado (total + multa já recebidos)
 * ATRASADO → vencimento já passou
 * HOJE     → vencimento é hoje
 * RENOVADO → já teve renovação e está em dia
 * EM ABERTO→ tem pagamento parcial e está em dia
 * ATIVO    → em dia, sem pagamentos
 */
export function statusContrato(c: ContratoCalculado, hoje: string): StatusContrato {
  if (c.quitadoEm || c.saldoCents <= 0) return "QUITADO";
  const dias = diffDays(c.vencimentoAtual, hoje);
  if (dias > 0) return "ATRASADO";
  if (dias === 0) return "HOJE";
  if (c.renovacoes > 0) return "RENOVADO";
  if (c.recebidoCents > 0) return "EM ABERTO";
  return "ATIVO";
}

/**
 * Regra principal da planilha: uma renovação é permitida quando o pagamento é
 * igual ou superior aos juros contratados e menor ou igual ao total em débito
 * (total do contrato + multa de atraso − o que já foi recebido).
 */
export function podeRenovar(
  pagamentoCents: number,
  jurosCents: number,
  totalEmDebitoCents: number,
): boolean {
  return pagamentoCents >= jurosCents && pagamentoCents <= totalEmDebitoCents;
}

export const COR_STATUS: Record<StatusContrato, string> = {
  ATRASADO: "var(--st-atrasado)",
  HOJE: "var(--st-hoje)",
  RENOVADO: "var(--st-renovado)",
  "EM ABERTO": "var(--st-aberto)",
  ATIVO: "var(--st-ativo)",
  QUITADO: "var(--st-quitado)",
};
