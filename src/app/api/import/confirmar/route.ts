import { NextRequest } from "next/server";
import { asc, eq, inArray } from "drizzle-orm";
import { api, exigir, HttpError } from "@/lib/api";
import { exigirUsuario } from "@/lib/auth";
import { idsContratosDoUsuario } from "@/lib/posse";
import { db } from "@/db";
import { clientes, contratos, pagamentos, renovacoes, type Contrato } from "@/db/schema";
import {
  analisarArquivo,
  normalizarChave as normalizarChaveAlias,
  normalizarLinhas,
  paraDataISO,
  paraModalidade,
  type AbaAnalisada,
} from "@/lib/importar";
import {
  calcularContrato,
  centsToDb,
  hojeISO,
  proximoVencimento,
  toCents,
  type Modalidade,
} from "@/lib/finance";
import { sincronizarContrato } from "@/lib/movimentos";

interface ConfigAba {
  tipo: "contratos" | "renovacoes" | "ignorar";
  mapping: Record<string, string>;
}

export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await exigirUsuario();
    const form = await req.formData();
    const arquivo = form.get("arquivo");
    exigir(arquivo instanceof File && arquivo.size > 0, "Arquivo ausente.");
    const cfgRaw = String(form.get("config") ?? "{}");
    let config: Record<string, ConfigAba> = {};
    try {
      config = JSON.parse(cfgRaw);
    } catch {
      throw new HttpError("Configuração de importação inválida.");
    }

    const buffer = Buffer.from(await arquivo.arrayBuffer());
    const analisado = analisarArquivo(buffer, arquivo.name);

    const abas: AbaAnalisada[] = [];
    for (const aba of analisado.abas) {
      const cfg = config[aba.nome];
      if (!cfg || cfg.tipo === "ignorar") continue;
      abas.push({ ...aba, tipo: cfg.tipo, mapping: cfg.mapping ?? aba.mapping });
    }
    exigir(abas.length, "Nenhuma aba foi marcada para importação.");

    const erros: string[] = [];
    const avisos: string[] = [];

    const existentes = await db.select().from(clientes).where(eq(clientes.usuarioId, uid));
    const clientePorNome = new Map<string, number>();
    for (const c of existentes) clientePorNome.set(normalizarChaveAlias(c.nome), c.id);

    const contratosExistentes: Contrato[] = existentes.length
      ? await db.select().from(contratos).where(inArray(contratos.clienteId, existentes.map((e) => e.id)))
      : [];
    const contratosPorCliente = new Map<string, typeof contratosExistentes>();
    for (const c of contratosExistentes) {
      const dono = existentes.find((e) => e.id === c.clienteId);
      if (!dono) continue;
      const key = normalizarChaveAlias(dono.nome);
      const arr = contratosPorCliente.get(key) ?? [];
      arr.push(c);
      contratosPorCliente.set(key, arr);
    }

    let clientesCriados = 0;
    let contratosCriados = 0;
    let pagamentosCriados = 0;
    let renovacoesCriadas = 0;
    const idsCriados: number[] = [];

    async function obterClienteId(nomeRaw: unknown): Promise<number | null> {
      const nome = String(nomeRaw ?? "").trim();
      if (!nome) return null;
      const key = normalizarChaveAlias(nome);
      const existente = clientePorNome.get(key);
      if (existente) return existente;
      const tel = null;
      const criados = await db.insert(clientes).values({ usuarioId: uid, nome, telefone: tel }).returning();
      clientePorNome.set(key, criados[0].id);
      contratosPorCliente.set(key, []);
      clientesCriados++;
      return criados[0].id;
    }

    /* ---------------- Contratos ---------------- */
    const linhasContrato = abas
      .filter((a) => a.tipo === "contratos")
      .flatMap((a) => normalizarLinhas(a, a.mapping));

    const contratoIdPorLinha = new Map<number, number>();
    const recebidoDesejado = new Map<number, number>();
    const somaRenovacoes = new Map<number, number>();

    for (let i = 0; i < linhasContrato.length; i++) {
      const linha = linhasContrato[i];
      const rotulo = `Contratos, linha ${i + 1}`;
      const nomeCliente = String(linha.cliente ?? "").trim();
      if (!nomeCliente) {
        erros.push(`${rotulo}: cliente ausente — linha ignorada.`);
        continue;
      }
      const dataEmprestimo = paraDataISO(linha.dataEmprestimo);
      if (!dataEmprestimo) {
        erros.push(`${rotulo} (${nomeCliente}): data do empréstimo ausente ou inválida — linha ignorada.`);
        continue;
      }
      const capitalCents = toCents(linha.capital);
      if (capitalCents <= 0) {
        erros.push(`${rotulo} (${nomeCliente}): capital inválido — linha ignorada.`);
        continue;
      }
      const modalidade: Modalidade = paraModalidade(linha.modalidade) ?? "quinzenal";
      const taxaCalc = resolverTaxa(linha.taxa, linha.juros, capitalCents);
      if (!taxaCalc) {
        erros.push(`${rotulo} (${nomeCliente}): taxa de juros não identificada (esperado 40 ou 50) — linha ignorada.`);
        continue;
      }

      const calc = calcularContrato(dataEmprestimo, modalidade, capitalCents, taxaCalc);
      const vencImportado = paraDataISO(linha.vencimento);
      const clienteId = await obterClienteId(nomeCliente);
      if (!clienteId) {
        erros.push(`${rotulo}: cliente ausente — linha ignorada.`);
        continue;
      }

      const inseridos = await db
        .insert(contratos)
        .values({
          clienteId,
          dataEmprestimo,
          modalidade,
          capital: centsToDb(capitalCents),
          taxaJuros: String(taxaCalc),
          juros: centsToDb(calc.juros),
          total: centsToDb(calc.total),
          vencimentoOriginal: calc.vencimento,
          vencimentoAtual: vencImportado ?? calc.vencimento,
          diaReferencia: calc.diaReferencia,
          observacoes: String(linha.observacoes ?? "").trim() || null,
        })
        .returning();
      const novoId = inseridos[0].id;
      idsCriados.push(novoId);
      contratoIdPorLinha.set(i, novoId);
      contratosCriados++;

      const key = normalizarChaveAlias(nomeCliente);
      const arr = contratosPorCliente.get(key) ?? [];
      arr.push(inseridos[0]);
      contratosPorCliente.set(key, arr);

      // O total recebido informado na planilha é reconciliado depois das renovações,
      // para não contar duas vezes o valor já registrado como renovação.
      const recebidoPlanilha = toCents(linha.valorRecebido);
      if (recebidoPlanilha > 0) recebidoDesejado.set(novoId, recebidoPlanilha);
    }

    /* ---------------- Renovações ---------------- */
    const linhasRenov = abas
      .filter((a) => a.tipo === "renovacoes")
      .flatMap((a) => normalizarLinhas(a, a.mapping))
      .map((linha, idx) => ({ linha, idx }))
      .sort((a, b) => {
        const da = paraDataISO(a.linha.dataPagamento) ?? "9999-12-31";
        const dbb = paraDataISO(b.linha.dataPagamento) ?? "9999-12-31";
        return da < dbb ? -1 : da > dbb ? 1 : a.idx - b.idx;
      });

    const contratoAlvo = new Map<string, { id: number; modalidade: Modalidade; diaRef: number; venc: string; capital: number }>();

    async function localizarContrato(nomeRaw: unknown, capitalRaw: unknown): Promise<{ id: number; modalidade: Modalidade; diaRef: number; venc: string; capital: number } | null> {
      const key = normalizarChaveAlias(String(nomeRaw ?? ""));
      if (!key) return null;
      const lista = contratosPorCliente.get(key) ?? [];
      if (!lista.length) return null;
      const capital = toCents(capitalRaw);
      let alvo = capital > 0 ? lista.find((c) => toCents(c.capital) === capital) : undefined;
      if (!alvo) alvo = lista[lista.length - 1];
      const id = alvo.id;
      const cacheado = contratoAlvo.get(`c${id}`);
      if (cacheado) return cacheado;
      const rents = await db.select().from(renovacoes).where(eq(renovacoes.contratoId, id)).orderBy(asc(renovacoes.ciclo));
      const venc = rents.length ? rents[rents.length - 1].novoVencimento : alvo.vencimentoAtual;
      const info = {
        id,
        modalidade: alvo.modalidade as Modalidade,
        diaRef: alvo.diaReferencia,
        venc,
        capital: toCents(alvo.capital),
      };
      contratoAlvo.set(`c${id}`, info);
      return info;
    }

    for (const { linha, idx } of linhasRenov) {
      const rotulo = `Renovações, linha ${idx + 1}`;
      const nomeCliente = String(linha.cliente ?? "").trim();
      const dataPagamento = paraDataISO(linha.dataPagamento);
      const valorPago = toCents(linha.valorPago);
      if (!nomeCliente || !dataPagamento || valorPago <= 0) {
        erros.push(`${rotulo}: cliente, data ou valor ausente — linha ignorada.`);
        continue;
      }
      const alvo = await localizarContrato(nomeCliente, linha.capital);
      if (!alvo) {
        erros.push(`${rotulo} (${nomeCliente}): nenhum contrato correspondente encontrado — renovação ignorada.`);
        continue;
      }

      // Não confiar no vencimento calculado/importado na planilha: cada ciclo começa
      // na data efetiva do pagamento da renovação (+15 ou +30 dias).
      const novoVenc = proximoVencimento(alvo.venc, dataPagamento, alvo.modalidade, alvo.diaRef);

      const pagamento = await db
        .insert(pagamentos)
        .values({
          contratoId: alvo.id,
          data: dataPagamento,
          valor: centsToDb(valorPago),
          tipo: "RENOVACAO",
          observacao: "Importado da planilha",
        })
        .returning();
      pagamentosCriados++;

      const anteriores = await db
        .select({ ciclo: renovacoes.ciclo })
        .from(renovacoes)
        .where(eq(renovacoes.contratoId, alvo.id))
        .orderBy(asc(renovacoes.ciclo));
      await db.insert(renovacoes).values({
        contratoId: alvo.id,
        pagamentoId: pagamento[0].id,
        dataPagamento,
        valorPago: centsToDb(valorPago),
        vencimentoAnterior: alvo.venc,
        novoVencimento: novoVenc,
        ciclo: (anteriores[anteriores.length - 1]?.ciclo ?? 0) + 1,
      });
      renovacoesCriadas++;
      somaRenovacoes.set(alvo.id, (somaRenovacoes.get(alvo.id) ?? 0) + valorPago);
      alvo.venc = novoVenc;
    }

    /* -------- Valor recebido informado na planilha (reconciliado) -------- */
    for (const [contratoId, desejado] of recebidoDesejado) {
      const jaRecebido = somaRenovacoes.get(contratoId) ?? 0;
      const restante = desejado - jaRecebido;
      if (restante <= 0) continue;
      await db.insert(pagamentos).values({
        contratoId,
        data: hojeISO(),
        valor: centsToDb(restante),
        tipo: "PAGAMENTO",
        observacao: "Importado da planilha",
      });
      pagamentosCriados++;
    }

    /* ---------------- Consistência final ---------------- */
    for (const idContrato of await idsContratosDoUsuario(uid)) await sincronizarContrato(idContrato);

    if (!contratosCriados && !renovacoesCriadas) {
      throw new HttpError("Nenhum registro pôde ser importado. Revise o mapeamento de colunas.", 422);
    }
    avisos.push(
      `${contratosCriados} contrato(s), ${renovacoesCriadas} renovação(ões), ${pagamentosCriados} pagamento(s) e ${clientesCriados} cliente(s) importados.`,
    );

    return { ok: true, erros, avisos, totais: { contratosCriados, renovacoesCriadas, pagamentosCriados, clientesCriados } };
  });
}

function resolverTaxa(taxaRaw: unknown, jurosRaw: unknown, capitalCents: number): number | null {
  let t = toCents(taxaRaw) / 100; // "40" vira 40.0
  if (t > 0 && t <= 1) t = t * 100; // 0.4 = 40%
  if (t > 0 && t <= 100) return Math.round(t * 100) / 100;
  const juros = toCents(jurosRaw);
  if (juros > 0 && capitalCents > 0) {
    const derivada = Math.round((juros * 100) / capitalCents);
    if (derivada > 0 && derivada <= 100) return derivada;
  }
  return null;
}
