"use client";

import { useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { Btn, Carga, ErroCaixa, useToast } from "@/components/ui";
import { api } from "@/lib/ui-helpers";
import { fmtBRL, fmtData, toCents } from "@/lib/finance";

type TipoAba = "contratos" | "renovacoes" | "ignorar";

interface CampoDef {
  key: string;
  label: string;
  obrigatorio?: boolean;
}

interface AbaPreview {
  nome: string;
  tipo: TipoAba;
  headers: string[];
  mapping: Record<string, string>;
  totalLinhas: number;
  linhas: Record<string, unknown>[];
  camposContrato: CampoDef[];
  camposRenovacao: CampoDef[];
}

interface Analise {
  nomeArquivo: string;
  abas: AbaPreview[];
}

interface Resultado {
  erros: string[];
  avisos: string[];
  totais: { contratosCriados: number; renovacoesCriadas: number; pagamentosCriados: number; clientesCriados: number };
}

const CAMPOS_DINHEIRO = new Set(["capital", "juros", "valorRecebido", "valorPago"]);
const CAMPOS_DATA = new Set([
  "dataEmprestimo",
  "vencimento",
  "dataPagamento",
  "vencimentoAnterior",
  "novoVencimento",
]);

function celulaTexto(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  if (CAMPOS_DATA.has(campo)) {
    const s = String(valor);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return fmtData(s);
    return s;
  }
  if (CAMPOS_DINHEIRO.has(campo)) {
    const c = toCents(valor);
    return c ? fmtBRL(c) : String(valor);
  }
  return String(valor);
}

export default function ImportarPage() {
  const { avisar } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [arquivo, setArquivo] = useState<File | null>(null);
  const [analise, setAnalise] = useState<Analise | null>(null);
  const [config, setConfig] = useState<Record<string, { tipo: TipoAba; mapping: Record<string, string> }>>({});
  const [lendo, setLendo] = useState(false);
  const [importando, setImportando] = useState(false);
  const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);


  async function lerArquivo(file: File) {
    setErro("");
    setResultado(null);
    setArquivo(file);
    setLendo(true);
    setAnalise(null);
    try {
      const fd = new FormData();
      fd.append("arquivo", file);
      const r = await api<Analise>("/api/import", { method: "POST", body: fd });
      setAnalise(r);
      const cfg: Record<string, { tipo: TipoAba; mapping: Record<string, string> }> = {};
      for (const aba of r.abas) cfg[aba.nome] = { tipo: aba.tipo, mapping: { ...aba.mapping } };
      setConfig(cfg);
    } catch (e) {
      setErro((e as Error).message);
      setArquivo(null);
    } finally {
      setLendo(false);
    }
  }

  async function confirmar() {
    if (!arquivo) return;
    setImportando(true);
    setErro("");
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      fd.append("config", JSON.stringify(config));
      const r = await api<Resultado>("/api/import/confirmar", { method: "POST", body: fd });
      setResultado(r);
      avisar("Importação concluída.");
      setAnalise(null);
      setArquivo(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setImportando(false);
    }
  }

  const abasImportaveis = analise?.abas.filter((a) => config[a.nome]?.tipo !== "ignorar") ?? [];
  const temContratos = abasImportaveis.some((a) => config[a.nome]?.tipo === "contratos");

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Importar planilha e backup</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Importa as abas <strong className="text-ink">Painel</strong>,{" "}
          <strong className="text-ink">Contratos</strong>,{" "}
          <strong className="text-ink">Renovações</strong> e{" "}
          <strong className="text-ink">Instruções</strong> da planilha existente. Somente dados — as
          fórmulas são descartadas e todos os cálculos são reconstruídos pelo sistema, preservando as
          datas de renovação.
        </p>
      </header>

      {erro ? <ErroCaixa erro={erro} /> : null}

      {/* Upload */}
      <section className="overflow-hidden cartao">
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="images/importar.jpg" alt="" className="h-32 w-full object-cover object-center opacity-45" />
          <div className="absolute inset-0 bg-gradient-to-r from-panel via-panel/80 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-1 px-4">
            <p className="rotulo">Arquivo</p>
            <p className="text-sm text-muted">
              Aceita <span className="font-mono text-ink">.xlsx</span>,{" "}
              <span className="font-mono text-ink">.xls</span> e{" "}
              <span className="font-mono text-ink">.xlsm</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.xlsm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void lerArquivo(f);
            }}
          />
          <Btn variant="primary" onClick={() => inputRef.current?.click()} carregando={lendo}>
            <Upload size={14} /> Selecionar planilha
          </Btn>
          <span className="text-sm text-muted">
            {arquivo ? (
              <span className="inline-flex items-center gap-2">
                <FileSpreadsheet size={14} className="text-positive" />
                {arquivo.name}
              </span>
            ) : (
              "Nenhum arquivo selecionado"
            )}
          </span>
        </div>
      </section>

      {lendo && !analise ? <Carga texto="Lendo planilha…" /> : null}

      {/* Prévia */}
      {analise ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Prévia da importação — {analise.nomeArquivo}</h2>
            <span className="text-xs text-faint">
              {abasImportaveis.length} aba(s) marcada(s) para importação
            </span>
          </div>

          {analise.abas.map((aba) => {
            const cfg = config[aba.nome] ?? { tipo: "ignorar" as TipoAba, mapping: {} };
            const campos = cfg.tipo === "renovacoes" ? aba.camposRenovacao : aba.camposContrato;
            return (
              <div key={aba.nome} className="cartao">
                <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2.5">
                  <span className="font-mono text-sm font-medium">{aba.nome}</span>
                  <span className="tnum text-[11px] text-faint">{aba.totalLinhas} linha(s)</span>
                  <select
                    value={cfg.tipo}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        [aba.nome]: { tipo: e.target.value as TipoAba, mapping: { ...c[aba.nome]?.mapping } },
                      }))
                    }
                    className="campo ml-auto !w-auto !py-1 text-xs"
                  >
                    <option value="ignorar">Ignorar aba</option>
                    <option value="contratos">Contratos</option>
                    <option value="renovacoes">Renovações</option>
                  </select>
                </div>

                {cfg.tipo !== "ignorar" ? (
                  <>
                    <div className="grid grid-cols-1 gap-3 border-b border-line bg-panel2 px-3 py-3 sm:grid-cols-2 lg:grid-cols-3">
                      {campos.map((campo) => (
                        <label key={campo.key} className="block">
                          <span className="rotulo mb-1 block">
                            {campo.label}
                            {campo.obrigatorio ? <span className="text-negative"> *</span> : null}
                          </span>
                          <select
                            value={cfg.mapping[campo.key] ?? ""}
                            onChange={(e) =>
                              setConfig((c) => ({
                                ...c,
                                [aba.nome]: {
                                  tipo: c[aba.nome].tipo,
                                  mapping: { ...c[aba.nome].mapping, [campo.key]: e.target.value },
                                },
                              }))
                            }
                            className="campo !py-1 text-xs"
                          >
                            <option value="">— não mapear —</option>
                            {aba.headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-[12px]">
                        <thead>
                          <tr className="border-b border-line bg-panel2">
                            {campos
                              .filter((c) => cfg.mapping[c.key])
                              .map((c) => (
                                <th key={c.key} className="rotulo px-3 py-2 text-left">
                                  {c.label}
                                </th>
                              ))}
                          </tr>
                        </thead>
                        <tbody>
                          {aba.linhas.slice(0, 25).map((linha, i) => (
                            <tr key={i} className="border-b border-line/70 last:border-b-0">
                              {campos
                                .filter((c) => cfg.mapping[c.key])
                                .map((c) => (
                                  <td key={c.key} className="tnum px-3 py-1.5 font-mono">
                                    {celulaTexto(c.key, linha[cfg.mapping[c.key]])}
                                  </td>
                                ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {aba.totalLinhas > 25 ? (
                      <p className="border-t border-line px-3 py-2 text-[11px] text-faint">
                        Mostrando 25 de {aba.totalLinhas} linhas. Todas serão importadas.
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="px-3 py-3 text-xs leading-relaxed text-faint">
                    {/painel|resumo/i.test(aba.nome)
                      ? "Aba Painel: valores resumidos da planilha. O sistema ignora esses totais e recalcula tudo a partir de Contratos e Renovações."
                      : /instru/i.test(aba.nome)
                        ? "Aba Instruções: apenas texto de apoio da planilha — nenhum dado é importado."
                        : "Aba ignorada — nenhum dado dela será importado."}
                  </p>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap justify-end gap-2">
            <Btn
              variant="ghost"
              onClick={() => {
                setAnalise(null);
                setArquivo(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              Cancelar
            </Btn>
            <Btn variant="primary" onClick={confirmar} carregando={importando} disabled={!temContratos}>
              {temContratos ? "Confirmar importação" : "Marque uma aba como Contratos"}
            </Btn>
          </div>
        </section>
      ) : null}

      {/* Resultado */}
      {resultado ? (
        <section className="cartao !border-positive/40 !bg-positive/5">
          <h2 className="border-b border-positive/25 px-4 py-3 text-sm font-semibold text-positive">
            Importação concluída
          </h2>
          <div className="grid grid-cols-2 gap-px bg-positive/20 sm:grid-cols-4">
            {[
              ["Clientes", resultado.totais.clientesCriados],
              ["Contratos", resultado.totais.contratosCriados],
              ["Renovações", resultado.totais.renovacoesCriadas],
              ["Pagamentos", resultado.totais.pagamentosCriados],
            ].map(([r, v]) => (
              <div key={String(r)} className="bg-[#0d1f20] px-3 py-3">
                <p className="rotulo">{r}</p>
                <p className="tnum mt-1.5 font-mono text-xl text-positive">{String(v)}</p>
              </div>
            ))}
          </div>
          {resultado.erros.length ? (
            <div className="px-4 py-3">
              <p className="rotulo mb-1.5">Linhas ignoradas ({resultado.erros.length})</p>
              <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-[#ff9aa8]">
                {resultado.erros.map((e, i) => (
                  <li key={i}>• {e}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="px-4 py-3 text-xs text-positive">Todas as linhas válidas foram importadas.</p>
          )}
          <div className="px-4 pb-4">
            <a href="/" className="text-sm text-info underline decoration-dotted">
              Ir para o painel
            </a>
          </div>
        </section>
      ) : null}

      {/* Backup e conta */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="cartao">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Backup</h2>
          <div className="space-y-3 px-4 py-4">
            <p className="text-sm leading-relaxed text-muted">
              Exporta clientes, contratos, pagamentos e renovações em um único arquivo JSON. Os dados
              ficam gravados no banco PostgreSQL — nada é guardado no navegador.
            </p>
            <a href="/api/backup" download>
              <Btn variant="outline">
                <Download size={14} /> Baixar backup completo
              </Btn>
            </a>
          </div>
        </section>

      </div>
    </div>
  );
}
