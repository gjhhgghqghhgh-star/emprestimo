import {
  date,
  customType,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

/** Usuários — cada conta enxerga somente os próprios dados. A senha é guardada apenas em hash (scrypt). */
export const usuarios = pgTable("usuarios", {
  id: serial("id").primaryKey(),
  nome: varchar("nome", { length: 120 }).notNull(),
  email: varchar("email", { length: 190 }).notNull().unique(),
  senhaHash: text("senha_hash").notNull(),
  criadoEm: timestamp("criado_em").notNull().defaultNow(),
});

/** Sessões — guardamos somente o SHA-256 do token; o token em si vive só no cookie. */
export const sessoes = pgTable(
  "sessoes",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    criadoEm: timestamp("criado_em").notNull().defaultNow(),
    expiraEm: timestamp("expira_em").notNull(),
  },
  (t) => [index("sessoes_usuario_idx").on(t.usuarioId)],
);

/** Clientes — pessoas que tomam o dinheiro emprestado. */
export const clientes = pgTable(
  "clientes",
  {
    id: serial("id").primaryKey(),
    /** Dono do cliente. Contratos, pagamentos e renovações herdam a posse por aqui. */
    usuarioId: integer("usuario_id").references(() => usuarios.id, { onDelete: "cascade" }),
    nome: varchar("nome", { length: 160 }).notNull(),
    telefone: varchar("telefone", { length: 40 }),
    observacoes: text("observacoes"),
    criadoEm: timestamp("criado_em").notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em").notNull().defaultNow(),
  },
  (t) => [index("clientes_nome_idx").on(t.nome), index("clientes_usuario_idx").on(t.usuarioId)],
);

/** Contratos de empréstimo. Juros calculados uma única vez sobre o capital inicial. */
export const contratos = pgTable(
  "contratos",
  {
    id: serial("id").primaryKey(),
    clienteId: integer("cliente_id")
      .notNull()
      .references(() => clientes.id, { onDelete: "cascade" }),
    dataEmprestimo: date("data_emprestimo").notNull(),
    modalidade: varchar("modalidade", { length: 16 }).notNull(), // 'quinzenal' | 'mensal'
    capital: numeric("capital", { precision: 14, scale: 2 }).notNull(),
    taxaJuros: numeric("taxa_juros", { precision: 6, scale: 2 }).notNull(), // 40 ou 50 (%)
    juros: numeric("juros", { precision: 14, scale: 2 }).notNull(),
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    vencimentoOriginal: date("vencimento_original").notNull(),
    vencimentoAtual: date("vencimento_atual").notNull(),
    diaReferencia: integer("dia_referencia").notNull(),
    quitadoEm: date("quitado_em"),
    observacoes: text("observacoes"),
    criadoEm: timestamp("criado_em").notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em").notNull().defaultNow(),
  },
  (t) => [
    index("contratos_cliente_idx").on(t.clienteId),
    index("contratos_vencimento_idx").on(t.vencimentoAtual),
  ],
);

/** Pagamentos — parciais, integrais ou de renovação. Nunca sobrescreve histórico. */
export const pagamentos = pgTable(
  "pagamentos",
  {
    id: serial("id").primaryKey(),
    contratoId: integer("contrato_id")
      .notNull()
      .references(() => contratos.id, { onDelete: "cascade" }),
    data: date("data").notNull(),
    valor: numeric("valor", { precision: 14, scale: 2 }).notNull(),
    tipo: varchar("tipo", { length: 20 }).notNull().default("PAGAMENTO"), // PAGAMENTO | RENOVACAO | QUITACAO
    observacao: text("observacao"),
    criadoEm: timestamp("criado_em").notNull().defaultNow(),
  },
  (t) => [
    index("pagamentos_contrato_idx").on(t.contratoId),
    index("pagamentos_data_idx").on(t.data),
  ],
);

/** Renovações — cada ciclo preserva as datas anteriores. */
export const renovacoes = pgTable(
  "renovacoes",
  {
    id: serial("id").primaryKey(),
    contratoId: integer("contrato_id")
      .notNull()
      .references(() => contratos.id, { onDelete: "cascade" }),
    pagamentoId: integer("pagamento_id"),
    dataPagamento: date("data_pagamento").notNull(),
    valorPago: numeric("valor_pago", { precision: 14, scale: 2 }).notNull(),
    vencimentoAnterior: date("vencimento_anterior").notNull(),
    novoVencimento: date("novo_vencimento").notNull(),
    ciclo: integer("ciclo").notNull(),
    /** Multa de atraso congelada até este ciclo — permanece no saldo devedor. */
    multaAcumulada: numeric("multa_acumulada", { precision: 14, scale: 2 }).notNull().default("0"),
    criadoEm: timestamp("criado_em").notNull().defaultNow(),
  },
  (t) => [index("renovacoes_contrato_idx").on(t.contratoId)],
);

export type Usuario = typeof usuarios.$inferSelect;
export type Cliente = typeof clientes.$inferSelect;
export type Contrato = typeof contratos.$inferSelect;
export type Pagamento = typeof pagamentos.$inferSelect;
export type Renovacao = typeof renovacoes.$inferSelect;


/** Cadastro público independente; anexos são guardados em bytea no PostgreSQL, sem URL pública. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const cadastrosPublicos = pgTable(
  "cadastros_publicos",
  {
    id: serial("id").primaryKey(),
    usuarioId: integer("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    nome: varchar("nome", { length: 160 }).notNull(),
    telefone: varchar("telefone", { length: 40 }).notNull(),
    cep: varchar("cep", { length: 12 }).notNull(),
    logradouro: varchar("logradouro", { length: 180 }).notNull(),
    numero: varchar("numero", { length: 30 }).notNull(),
    complemento: varchar("complemento", { length: 100 }),
    bairro: varchar("bairro", { length: 100 }).notNull(),
    cidade: varchar("cidade", { length: 100 }).notNull(),
    uf: varchar("uf", { length: 2 }).notNull(),
    familiar1Nome: varchar("familiar1_nome", { length: 160 }).notNull(),
    familiar1Telefone: varchar("familiar1_telefone", { length: 40 }).notNull(),
    familiar1Parentesco: varchar("familiar1_parentesco", { length: 60 }),
    familiar2Nome: varchar("familiar2_nome", { length: 160 }).notNull(),
    familiar2Telefone: varchar("familiar2_telefone", { length: 40 }).notNull(),
    familiar2Parentesco: varchar("familiar2_parentesco", { length: 60 }),
    consentimentoEm: timestamp("consentimento_em").notNull(),
    criadoEm: timestamp("criado_em").notNull().defaultNow(),
  },
  (t) => [index("cadastros_publicos_usuario_idx").on(t.usuarioId), index("cadastros_publicos_criado_idx").on(t.criadoEm)],
);

export const cadastrosArquivos = pgTable(
  "cadastros_arquivos",
  {
    id: serial("id").primaryKey(),
    cadastroId: integer("cadastro_id").notNull().references(() => cadastrosPublicos.id, { onDelete: "cascade" }),
    tipo: varchar("tipo", { length: 32 }).notNull(),
    nomeOriginal: varchar("nome_original", { length: 180 }).notNull(),
    mimeType: varchar("mime_type", { length: 80 }).notNull(),
    tamanho: integer("tamanho").notNull(),
    conteudo: bytea("conteudo").notNull(),
    criadoEm: timestamp("criado_em").notNull().defaultNow(),
  },
  (t) => [index("cadastros_arquivos_cadastro_idx").on(t.cadastroId)],
);
