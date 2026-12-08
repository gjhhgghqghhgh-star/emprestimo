import { NextRequest } from "next/server";
import { api, exigir, HttpError } from "@/lib/api";
import { exigirUsuario } from "@/lib/auth";
import { analisarArquivo, CAMPOS_CONTRATO, CAMPOS_RENOVACAO, normalizarLinhas, type AbaAnalisada } from "@/lib/importar";

export async function POST(req: NextRequest) {
  return api(async () => {
    await exigirUsuario();
    const form = await req.formData();
    const arquivo = form.get("arquivo");
    exigir(arquivo instanceof File && arquivo.size > 0, "Selecione um arquivo .xlsx ou .xls.");
    const nome = arquivo.name.toLowerCase();
    exigir(nome.endsWith(".xlsx") || nome.endsWith(".xls") || nome.endsWith(".xlsm"), "Formato inválido. Use .xlsx ou .xls.");

    const buffer = Buffer.from(await arquivo.arrayBuffer());
    let analisado;
    try {
      analisado = analisarArquivo(buffer, arquivo.name);
    } catch {
      throw new HttpError("Não foi possível ler a planilha. Verifique se o arquivo é válido.", 422);
    }
    exigir(analisado.abas.length, "A planilha não contém abas legíveis.");

    const abas = analisado.abas.map((a: AbaAnalisada) => {
      const linhas = normalizarLinhas(a, a.mapping);
      return {
        nome: a.nome,
        tipo: a.tipo,
        headers: a.headers,
        mapping: a.mapping,
        totalLinhas: a.totalLinhas,
        linhas: linhas.slice(0, 40),
        camposContrato: CAMPOS_CONTRATO,
        camposRenovacao: CAMPOS_RENOVACAO,
        obrigatorios: (a.tipo === "renovacoes" ? CAMPOS_RENOVACAO : CAMPOS_CONTRATO)
          .filter((c) => c.obrigatorio)
          .map((c) => c.key),
      };
    });

    return { nomeArquivo: arquivo.name, abas };
  });
}
