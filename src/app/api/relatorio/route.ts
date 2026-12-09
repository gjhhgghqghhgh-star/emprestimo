import { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { exigirUsuario } from "@/lib/auth";
import { hojeISO } from "@/lib/finance";
import { listarContratos, resumoDashboard } from "@/lib/queries";
import type { RelatorioMensal, RelatorioPagamento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) - 1;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export async function GET(req: NextRequest) {
  return api(async (): Promise<RelatorioMensal> => {
    const uid = await exigirUsuario();
    const hoje = hojeISO();
    const pedido = req.nextUrl.searchParams.get("mes") ?? "";
    const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : hoje.slice(0, 7);
    const noMes = (d: string | null | undefined, alvo = mes) => !!d && d.startsWith(alvo);

    const lista = await listarContratos(uid, hoje);

    // Pagamentos do mês (de todos os contratos da conta).
    const pagamentos: RelatorioPagamento[] = [];
    let recebidoMesAnterior = 0;
    const anterior = mesAnterior(mes);
    for (const c of lista) {
      for (const p of c.pagamentos) {
        if (noMes(p.data)) {
          pagamentos.push({
            id: p.id,
            data: p.data,
            contratoId: c.id,
            clienteNome: c.clienteNome,
            tipo: p.tipo,
            valorCents: p.valorCents,
            observacao: p.observacao,
          });
        } else if (noMes(p.data, anterior)) {
          recebidoMesAnterior += p.valorCents;
        }
      }
    }
    pagamentos.sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);

    const soma = (tipo?: string) =>
      pagamentos.filter((p) => !tipo || p.tipo === tipo).reduce((s, p) => s + p.valorCents, 0);

    const [ano, nm] = mes.split("-").map(Number);
    const diasNoMes = new Date(Date.UTC(ano, nm, 0)).getUTCDate();
    const porDia = Array.from({ length: diasNoMes }, (_, i) => ({ dia: i + 1, valorCents: 0 }));
    for (const p of pagamentos) porDia[Number(p.data.slice(8, 10)) - 1].valorCents += p.valorCents;

    const clientes = new Map<number, { clienteId: number; clienteNome: string; valorCents: number; qtd: number }>();
    for (const c of lista) {
      for (const p of c.pagamentos) {
        if (!noMes(p.data)) continue;
        const acc = clientes.get(c.clienteId) ?? { clienteId: c.clienteId, clienteNome: c.clienteNome, valorCents: 0, qtd: 0 };
        acc.valorCents += p.valorCents;
        acc.qtd += 1;
        clientes.set(c.clienteId, acc);
      }
    }

    const novos = lista.filter((c) => noMes(c.dataEmprestimo));
    const renovacoes = pagamentos.filter((p) => p.tipo === "RENOVACAO");
    const vencem = lista.filter((c) => c.status !== "QUITADO" && noMes(c.vencimentoAtual));
    const resumo = resumoDashboard(lista);

    return {
      mes,
      hoje,
      recebido: {
        totalCents: soma(),
        qtdPagamentos: pagamentos.length,
        pagamentosCents: soma("PAGAMENTO"),
        renovacoesCents: soma("RENOVACAO"),
        quitacoesCents: soma("QUITACAO"),
        mesAnteriorCents: recebidoMesAnterior,
      },
      emprestado: {
        qtd: novos.length,
        capitalCents: novos.reduce((s, c) => s + c.capitalCents, 0),
        jurosCents: novos.reduce((s, c) => s + c.jurosCents, 0),
      },
      renovacoes: { qtd: renovacoes.length, valorCents: renovacoes.reduce((s, p) => s + p.valorCents, 0) },
      vencimentos: { qtd: vencem.length, saldoCents: vencem.reduce((s, c) => s + Math.max(0, c.saldoCents), 0) },
      situacaoHoje: {
        saldoAbertoCents: resumo.saldoAbertoCents,
        qtdAtrasados: resumo.qtdAtrasados,
        multaAtrasoCents: resumo.multaAtrasoCents,
      },
      porDia,
      pagamentos,
      porCliente: [...clientes.values()].sort((a, b) => b.valorCents - a.valorCents),
      novosContratos: novos
        .sort((a, b) => b.dataEmprestimo.localeCompare(a.dataEmprestimo))
        .map((c) => ({
          id: c.id,
          clienteNome: c.clienteNome,
          dataEmprestimo: c.dataEmprestimo,
          modalidade: c.modalidade,
          capitalCents: c.capitalCents,
          jurosCents: c.jurosCents,
          taxa: c.taxa,
        })),
      quitados: lista
        .filter((c) => noMes(c.quitadoEm))
        .sort((a, b) => (b.quitadoEm ?? "").localeCompare(a.quitadoEm ?? ""))
        .map((c) => ({ id: c.id, clienteNome: c.clienteNome, quitadoEm: c.quitadoEm as string, totalCents: c.recebidoCents })),
    };
  });
}
