import type { Modalidade, StatusContrato } from "@/lib/finance";

/** Tipos compartilhados entre servidor e cliente (sem dependências de banco). */

export interface PagamentoVM {
  id: number;
  data: string;
  valorCents: number;
  tipo: string;
  observacao: string | null;
}

export interface RenovacaoVM {
  id: number;
    dataPagamento: string;
    valorPagoCents: number;
    vencimentoAnterior: string;
    novoVencimento: string;
    ciclo: number;
    /** Multa de atraso congelada até este ciclo (fica no saldo devedor). */
    multaAcumuladaCents: number;
}

export interface ContratoVM {
  id: number;
  clienteId: number;
  clienteNome: string;
  clienteTelefone: string | null;
  dataEmprestimo: string;
  modalidade: Modalidade;
  capitalCents: number;
  taxa: number;
  jurosCents: number;
  totalCents: number;
  /** total do contrato + multa de atraso */
  totalEmDebitoCents: number;
  vencimentoOriginal: string;
  vencimentoAtual: string;
  proximoVencimento: string | null;
  diaReferencia: number;
  quitadoEm: string | null;
  observacoes: string | null;
  recebidoCents: number;
  saldoCents: number;
  diasAtraso: number;
  /** Multa total (ciclos anteriores + ciclo atual) — entra no total em débito. */
  multaCents: number;
  /** Parte da multa já congelada em renovações anteriores. */
  multaAcumuladaCents: number;
  status: StatusContrato;
  elegivelRenovacao: boolean;
  qtdRenovacoes: number;
  pagamentos: PagamentoVM[];
  renovacoes: RenovacaoVM[];
  criadoEm: Date | string;
}

export interface ResumoDashboard {
  capitalEmprestadoCents: number;
  totalRecebidoCents: number;
  saldoAbertoCents: number;
  jurosContratadosCents: number;
  multaAtrasoCents: number;
  qtdContratos: number;
  qtdAtrasados: number;
  qtdVencemHoje: number;
  qtdQuitados: number;
  qtdAtivos: number;
  qtdElegiveisRenovacao: number;
}

export interface ClienteVM {
  id: number;
  nome: string;
  telefone: string | null;
  observacoes: string | null;
  criadoEm: Date | string;
  qtdContratos: number;
  saldoDevedorCents: number;
  recebidoCents: number;
  contratosAbertos: number;
}

export interface RelatorioPagamento {
  id: number;
  data: string;
  contratoId: number;
  clienteNome: string;
  tipo: string;
  valorCents: number;
  observacao: string | null;
}

export interface RelatorioMensal {
  mes: string; // AAAA-MM
  hoje: string;
  recebido: {
    totalCents: number;
    qtdPagamentos: number;
    pagamentosCents: number;
    renovacoesCents: number;
    quitacoesCents: number;
    mesAnteriorCents: number;
  };
  emprestado: { qtd: number; capitalCents: number; jurosCents: number };
  renovacoes: { qtd: number; valorCents: number };
  vencimentos: { qtd: number; saldoCents: number };
  situacaoHoje: { saldoAbertoCents: number; qtdAtrasados: number; multaAtrasoCents: number };
  porDia: { dia: number; valorCents: number }[];
  pagamentos: RelatorioPagamento[];
  porCliente: { clienteId: number; clienteNome: string; valorCents: number; qtd: number }[];
  novosContratos: {
    id: number;
    clienteNome: string;
    dataEmprestimo: string;
    modalidade: string;
    capitalCents: number;
    jurosCents: number;
    taxa: number;
  }[];
  quitados: { id: number; clienteNome: string; quitadoEm: string; totalCents: number }[];
}
