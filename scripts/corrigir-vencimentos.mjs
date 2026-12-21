// Corrige renovações antigas em que os dias de atraso foram somados ao novo vencimento.
//
//   Só listar (não altera nada):
//     DATABASE_URL=... node --experimental-strip-types scripts/corrigir-vencimentos.mjs
//   Gravar as correções (faça um backup antes):
//     DATABASE_URL=... node --experimental-strip-types scripts/corrigir-vencimentos.mjs --aplicar
//
// Só altera datas que batem exatamente com o cálculo antigo. Datas vindas de planilha
// ou fora desse padrão são mantidas. Contratos quitados e multas já gravadas não mudam.
import pg from "pg";
import { proximoVencimento } from "../src/lib/finance.ts";

const aplicar = process.argv.includes("--aplicar");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query("BEGIN");

const { rows: contratos } = await db.query(
  `SELECT id, modalidade, dia_referencia AS dia, vencimento_atual::text AS atual
     FROM contratos WHERE quitado_em IS NULL ORDER BY id`,
);
let total = 0;
for (const c of contratos) {
  const { rows } = await db.query(
    `SELECT id, ciclo, data_pagamento::text AS pago, vencimento_anterior::text AS anterior,
            novo_vencimento::text AS novo
       FROM renovacoes WHERE contrato_id = $1 ORDER BY ciclo, id`,
    [c.id],
  );
  let corrigido = null; // novo vencimento da renovação anterior, se foi corrigido
  let ultimo = null;
  for (const r of rows) {
    const anterior = corrigido ?? r.anterior;
    const comAtraso = r.pago > r.anterior && r.novo === proximoVencimento(r.pago, c.modalidade, c.dia);
    const emCadeia = corrigido && r.novo === proximoVencimento(r.anterior, c.modalidade, c.dia);
    const novo = comAtraso || emCadeia ? proximoVencimento(anterior, c.modalidade, c.dia) : r.novo;
    if (novo !== r.novo || anterior !== r.anterior) {
      total++;
      console.log(`Contrato #${c.id}, renovação ${r.ciclo}: ${r.anterior} -> ${r.novo}  passa a  ${anterior} -> ${novo}`);
      await db.query(
        "UPDATE renovacoes SET vencimento_anterior = $1, novo_vencimento = $2 WHERE id = $3",
        [anterior, novo, r.id],
      );
    }
    corrigido = novo !== r.novo ? novo : null;
    ultimo = { antigo: r.novo, novo };
  }
  if (ultimo && ultimo.antigo !== ultimo.novo && c.atual === ultimo.antigo) {
    await db.query("UPDATE contratos SET vencimento_atual = $1, atualizado_em = now() WHERE id = $2", [ultimo.novo, c.id]);
  }
}

await db.query(aplicar ? "COMMIT" : "ROLLBACK");
await db.end();
console.log(
  total === 0
    ? "Nenhuma renovação para corrigir."
    : `${total} renovação(ões) ${aplicar ? "corrigida(s)." : "a corrigir. Nada foi gravado; use --aplicar."}`,
);
