import * as XLSX from "xlsx";
import { isValidISO, toISO, type Modalidade } from "@/lib/finance";

export type TipoAba = "contratos" | "renovacoes" | "ignorar";

export interface CampoDef {
  key: string;
  label: string;
  obrigatorio?: boolean;
}

export const CAMPOS_CONTRATO: CampoDef[] = [
  { key: "cliente", label: "Cliente", obrigatorio: true },
  { key: "telefone", label: "Telefone" },
  { key: "dataEmprestimo", label: "Data do empréstimo", obrigatorio: true },
  { key: "modalidade", label: "Modalidade (quinzenal/mensal)" },
  { key: "capital", label: "Capital emprestado", obrigatorio: true },
  { key: "taxa", label: "Taxa de juros (%)" },
  { key: "juros", label: "Juros contratados (R$)" },
  { key: "vencimento", label: "Vencimento atual" },
  { key: "valorRecebido", label: "Valor recebido" },
  { key: "observacoes", label: "Observações" },
];

export const CAMPOS_RENOVACAO: CampoDef[] = [
  { key: "cliente", label: "Cliente", obrigatorio: true },
  { key: "capital", label: "Capital do contrato" },
  { key: "dataPagamento", label: "Data do pagamento", obrigatorio: true },
  { key: "valorPago", label: "Valor pago", obrigatorio: true },
  { key: "vencimentoAnterior", label: "Vencimento anterior" },
  { key: "novoVencimento", label: "Novo vencimento" },
];

const ALIASES: Record<string, string[]> = {
  cliente: ["cliente", "nome", "nomedocliente", "devedor", "tomador", "pessoa", "clientes"],
  telefone: ["telefone", "fone", "celular", "tel", "whatsapp", "numero"],
  dataEmprestimo: [
    "dataemprestimo",
    "datadoemprestimo",
    "dataemprstimo",
    "data",
    "datadocontrato",
    "datacontrato",
    "datainicial",
    "emprestimodata",
  ],
  modalidade: ["modalidade", "tipo", "periodicidade", "ciclo", "prazo", "frequencia"],
  capital: [
    "capital",
    "valoremprstimo",
    "valoremprestimo",
    "valor",
    "montante",
    "emprestado",
    "principal",
    "valorcapital",
    "quantia",
  ],
  taxa: ["taxa", "taxadejuros", "taxajuros", "percentual", "jurospercentual", "taxaempercentual", "porcentagem"],
  juros: ["juros", "valordosjuros", "jurosvalor", "juroscontratados", "rendimento"],
  vencimento: [
    "vencimento",
    "vencimentoatual",
    "datavencimento",
    "venc",
    "proximovencimento",
    "datadevencimento",
    "vencimentoinicial",
  ],
  valorRecebido: [
    "valorrecebido",
    "recebido",
    "valorpago",
    "pago",
    "totalpago",
    "valorrecolhido",
    "recebidoateagora",
  ],
  observacoes: ["observacao", "observacoes", "obs", "nota", "anotacoes", "comentarios"],
  dataPagamento: ["datapagamento", "data", "datadopagamento", "datadorecebimento", "recebimentodata"],
  valorPago: ["valorpago", "valor", "pagamento", "valorrecebido", "valorrecebido", "quantia"],
  vencimentoAnterior: ["vencimentoanterior", "vencimentoatual", "vencimento", "anterior"],
  novoVencimento: [
    "novovencimento",
    "proximoVencimento".toLowerCase(),
    "novovenc",
    "vencimentonovo",
    "proximovencimento",
    "vencimentoatual",
  ],
};

export function normalizarChave(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function detectarMapping<T extends string>(headers: string[], campos: CampoDef[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const usados = new Set<string>();
  for (const campo of campos) {
    const aliases = [normalizarChave(campo.key), ...(ALIASES[campo.key] ?? []).map(normalizarChave)];
    let achou = "";
    // 1) correspondência exata
    for (const h of headers) {
      const k = normalizarChave(h);
      if (!k || usados.has(h)) continue;
      if (aliases.includes(k)) {
        achou = h;
        break;
      }
    }
    // 2) correspondência por conteúdo
    if (!achou) {
      for (const h of headers) {
        const k = normalizarChave(h);
        if (!k || usados.has(h)) continue;
        if (aliases.some((a) => a.length > 3 && (k.includes(a) || a.includes(k)))) {
          achou = h;
          break;
        }
      }
    }
    if (achou) {
      mapping[campo.key] = achou;
      usados.add(achou);
    }
  }
  return mapping;
}

export interface AbaAnalisada {
  nome: string;
  tipo: TipoAba;
  headers: string[];
  mapping: Record<string, string>;
  linhas: Record<string, unknown>[];
  totalLinhas: number;
}

export interface ArquivoAnalizado {
  abas: AbaAnalisada[];
  nomeArquivo: string;
}

function pontuar(mapping: Record<string, string>, obrigatorios: string[]): number {
  return obrigatorios.filter((k) => mapping[k]).length * 10 + Object.keys(mapping).length;
}

function escolherTipo(nome: string, headers: string[], mappingContrato: Record<string, string>, mappingRenov: Record<string, string>): TipoAba {
  const n = normalizarChave(nome);
  if (/contrato|emprestimo|operacao/.test(n)) return "contratos";
  if (/renov|ciclo|rollover/.test(n)) return "renovacoes";
  if (/painel|instru|resumo|config/.test(n)) return "ignorar";

  const pc = pontuar(mappingContrato, ["cliente", "capital", "dataEmprestimo"]);
  const pr = pontuar(mappingRenov, ["cliente", "valorPago", "dataPagamento"]);
  if (pc >= 20 && pc >= pr) return "contratos";
  if (pr >= 20) return "renovacoes";
  if (pc > 0) return "contratos";
  return "ignorar";
}

/** Lê a planilha e devolve abas, cabeçalhos, mapeamento detectado e linhas brutas. */
export function analisarArquivo(buffer: Buffer, nomeArquivo: string): ArquivoAnalizado {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const abas: AbaAnalisada[] = [];

  for (const nome of wb.SheetNames) {
    const sheet = wb.Sheets[nome];
    if (!sheet) continue;
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });
    if (!aoa.length) {
      abas.push({ nome, tipo: "ignorar", headers: [], mapping: {}, linhas: [], totalLinhas: 0 });
      continue;
    }

    let melhor = { skip: 0, headers: [] as string[], linhas: [] as Record<string, unknown>[], score: -1, mappingC: {} as Record<string, string>, mappingR: {} as Record<string, string> };

    for (let skip = 0; skip <= 4 && skip < aoa.length; skip++) {
      const raw = aoa[skip] ?? [];
      const headers = raw.map((h, i) => String(h ?? `col${i + 1}`).trim());
      const corpo = aoa
        .slice(skip + 1)
        .filter((r) => Array.isArray(r) && r.some((v) => v !== null && v !== undefined && String(v).trim() !== ""));
      if (!headers.some((h) => h && normalizarChave(h))) continue;
      const mappingC = detectarMapping(headers, CAMPOS_CONTRATO);
      const mappingR = detectarMapping(headers, CAMPOS_RENOVACAO);
      const score = Math.max(
        pontuar(mappingC, ["cliente", "capital", "dataEmprestimo"]),
        pontuar(mappingR, ["cliente", "valorPago", "dataPagamento"]),
      );
      if (score > melhor.score) {
        melhor = {
          skip,
          headers,
          linhas: corpo.map((row) => {
            const obj: Record<string, unknown> = {};
            headers.forEach((h, i) => (obj[h] = Array.isArray(row) ? row[i] : null));
            return obj;
          }),
          score,
          mappingC,
          mappingR,
        };
      }
    }

    const tipo = escolherTipo(nome, melhor.headers, melhor.mappingC, melhor.mappingR);
    const mapping = tipo === "renovacoes" ? melhor.mappingR : melhor.mappingC;
    abas.push({
      nome,
      tipo,
      headers: melhor.headers,
      mapping,
      linhas: melhor.linhas,
      totalLinhas: melhor.linhas.length,
    });
  }

  return { abas, nomeArquivo };
}

/* ------------------------------------------------------------------ */
/* Normalização de células                                             */
/* ------------------------------------------------------------------ */

export const CAMPOS_DATA = new Set([
  "dataEmprestimo",
  "vencimento",
  "dataPagamento",
  "vencimentoAnterior",
  "novoVencimento",
]);

export function paraDataISO(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  }
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v.trim())) {
    return v.trim().slice(0, 10);
  }
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const ms = Math.round((v - 25569) * 86400000);
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    let ano = Number(m[3]);
    if (ano < 100) ano += ano < 70 ? 2000 : 1900;
    return `${String(ano).padStart(4, "0")}-${String(Number(m[2])).padStart(2, "0")}-${String(Number(m[1])).padStart(2, "0")}`;
  }
  m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (m) return `${m[1]}-${String(Number(m[2])).padStart(2, "0")}-${String(Number(m[3])).padStart(2, "0")}`;
  if (isValidISO(s)) return s.slice(0, 10);
  return null;
}

export function paraModalidade(v: unknown): Modalidade | null {
  const s = normalizarChave(v);
  if (!s) return null;
  if (s.includes("quin") || s === "15" || s === "q") return "quinzenal";
  if (s.includes("mens") || s === "m" || s === "30") return "mensal";
  return null;
}

export interface LinhaNormalizada {
  [campo: string]: unknown;
  _erros: string[];
}

function fields(tipo: TipoAba): CampoDef[] {
  return tipo === "renovacoes" ? CAMPOS_RENOVACAO : CAMPOS_CONTRATO;
}

/** Aplica o mapeamento escolhido e converte cada célula para o tipo esperado. */
export function normalizarLinhas(
  aba: AbaAnalisada,
  mapping: Record<string, string>,
): LinhaNormalizada[] {
  const campos = fields(aba.tipo);
  return aba.linhas.map((linha) => {
    const out: LinhaNormalizada = { _erros: [] };
    for (const campo of campos) {
      const col = mapping[campo.key];
      const bruto = col ? (linha[col] ?? null) : null;
      out[campo.key] = CAMPOS_DATA.has(campo.key) ? paraDataISO(bruto) : bruto;
    }
    return out;
  });
}

export { toISO };
