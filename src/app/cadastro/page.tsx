"use client";

import { useState, useRef, type ChangeEvent, type FormEvent, type HTMLInputTypeAttribute } from "react";
import { createClient } from "@supabase/supabase-js";
import { CheckCircle2, FileImage, FileText, ShieldCheck, UploadCloud } from "lucide-react";

const TIPOS = [
  { tipo: "comprovante", label: "Comprovante de residência", ajuda: "Conta de água, luz, telefone ou documento equivalente. PDF ou imagem.", accept: "image/jpeg,image/png,image/webp,application/pdf" },
  { tipo: "rg_frente", label: "RG — frente", ajuda: "Foto nítida da parte da frente do documento.", accept: "image/jpeg,image/png,image/webp" },
  { tipo: "rg_verso", label: "RG — verso", ajuda: "Foto nítida da parte de trás do documento.", accept: "image/jpeg,image/png,image/webp" },
  { tipo: "foto_casa", label: "Foto da frente da residência", ajuda: "Fotografe a fachada da casa, de preferência mostrando a entrada.", accept: "image/jpeg,image/png,image/webp" },
  { tipo: "selfie_identidade", label: "Foto segurando o RG", ajuda: "Mostre o rosto e o documento na mesma foto, com os dados legíveis.", accept: "image/jpeg,image/png,image/webp" },
] as const;

type TipoArquivo = (typeof TIPOS)[number]["tipo"];
type Campos = {
  nome: string; telefone: string; cep: string; logradouro: string; numero: string;
  complemento: string; bairro: string; cidade: string; uf: string;
  familiar1Nome: string; familiar1Telefone: string; familiar1Parentesco: string;
  familiar2Nome: string; familiar2Telefone: string; familiar2Parentesco: string;
};
const INICIAL: Campos = {
  nome: "", telefone: "", cep: "", logradouro: "", numero: "", complemento: "", bairro: "",
  cidade: "", uf: "", familiar1Nome: "", familiar1Telefone: "", familiar1Parentesco: "",
  familiar2Nome: "", familiar2Telefone: "", familiar2Parentesco: "",
};

function Campo({ label, value, onChange, required = true, type = "text", placeholder = "", maxLength = 180, inputMode }: {
  label: string; value: string; onChange: (v: string) => void; required?: boolean; type?: HTMLInputTypeAttribute; placeholder?: string; maxLength?: number; inputMode?: "text" | "numeric" | "tel";
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted">{label}{required ? " *" : ""}</span>
      <input className="campo" type={type} value={value} required={required} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} maxLength={maxLength} inputMode={inputMode} />
    </label>
  );
}

export default function CadastroPublicoPage() {
  const [campos, setCampos] = useState<Campos>(INICIAL);
  const [arquivos, setArquivos] = useState<Record<TipoArquivo, File | null>>({
    comprovante: null, rg_frente: null, rg_verso: null, foto_casa: null, selfie_identidade: null,
  });
  const [consentimento, setConsentimento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [concluido, setConcluido] = useState(false);
  const [consultaCep, setConsultaCep] = useState<"idle" | "loading" | "success" | "not-found" | "error">("idle");
  const consultaCepId = useRef(0);

  function alterar<K extends keyof Campos>(chave: K, valor: Campos[K]) {
    setCampos((atual) => ({ ...atual, [chave]: valor }));
  }

  async function alterarCep(valor: string) {
    const cep = valor.replace(/[^0-9]/g, "").slice(0, 8);
    alterar("cep", cep.length > 5 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep);
    const id = ++consultaCepId.current;
    if (cep.length !== 8) {
      setConsultaCep("idle");
      return;
    }

    setConsultaCep("loading");
    try {
      const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { cache: "no-store" });
      if (!resposta.ok) throw new Error("Falha na consulta");
      const endereco = await resposta.json();
      if (id !== consultaCepId.current) return;
      if (endereco.erro) {
        setConsultaCep("not-found");
        return;
      }
      setCampos((atual) => ({
        ...atual,
        logradouro: endereco.logradouro || atual.logradouro,
        bairro: endereco.bairro || atual.bairro,
        cidade: endereco.localidade || atual.cidade,
        uf: endereco.uf || atual.uf,
      }));
      setConsultaCep("success");
    } catch {
      if (id === consultaCepId.current) setConsultaCep("error");
    }
  }

  function selecionar(tipo: TipoArquivo, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (file && file.size > 10 * 1024 * 1024) {
      setErro("Cada arquivo pode ter no máximo 10 MB.");
      e.target.value = "";
      return;
    }
    setErro("");
    setArquivos((atual) => ({ ...atual, [tipo]: file }));
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formElement = e.currentTarget;
    const website = (e.currentTarget.elements.namedItem("website") as HTMLInputElement | null)?.value ?? "";
    setErro("");
    if (!consentimento) {
      setErro("Confirme a leitura do aviso de privacidade para continuar.");
      return;
    }
    if (TIPOS.some(({ tipo }) => !arquivos[tipo])) {
      setErro("Selecione todos os cinco documentos solicitados.");
      return;
    }
    const selecionados = TIPOS.map(({ tipo }) => ({ tipo, file: arquivos[tipo]! }));
    if (selecionados.reduce((s, f) => s + f.file.size, 0) > 30 * 1024 * 1024) {
      setErro("O tamanho total dos documentos não pode ultrapassar 30 MB.");
      return;
    }

    setEnviando(true);
    let cadastroId: number | null = null;
    try {
      const iniciar = await fetch("/api/cadastro/iniciar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...campos,
          consentimento,
          website,
          arquivos: selecionados.map(({ tipo, file }) => ({
            tipo, nome: file.name, mimeType: file.type, tamanho: file.size,
          })),
        }),
      });
      const dados = await iniciar.json();
      if (!iniciar.ok) throw new Error(dados.erro ?? "Não foi possível iniciar o cadastro.");
      cadastroId = dados.cadastroId;

      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anon) throw new Error("O envio de documentos ainda não está configurado.");
      const supabase = createClient(url, anon);

      for (const upload of dados.uploads as { tipo: TipoArquivo; path: string; token: string }[]) {
        const file = arquivos[upload.tipo];
        if (!file) throw new Error("Um dos documentos não foi selecionado.");
        const { error: uploadError } = await supabase.storage
          .from("cadastros-clientes")
          .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type, upsert: false });
        if (uploadError) throw new Error(`Falha ao enviar ${file.name}: ${uploadError.message}`);
      }

      const finalizar = await fetch("/api/cadastro/finalizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cadastroId }),
      });
      const resultado = await finalizar.json();
      if (!finalizar.ok) throw new Error(resultado.erro ?? "Não foi possível concluir o cadastro.");
      setConcluido(true);
      formElement.reset();
      setCampos(INICIAL);
      setArquivos({ comprovante: null, rg_frente: null, rg_verso: null, foto_casa: null, selfie_identidade: null });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Ocorreu um erro ao enviar o cadastro.");
    } finally {
      setEnviando(false);
    }
  }

  if (concluido) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-2xl items-center px-4 py-10">
        <section className="cartao w-full p-7 text-center sm:p-10">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-positive/10 text-positive"><CheckCircle2 size={32} /></span>
          <h1 className="mt-5 text-2xl font-extrabold">Cadastro enviado</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">Recebemos seus dados e documentos. A equipe responsável fará a análise e entrará em contato se precisar de alguma informação adicional.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-8 sm:py-12">
      <header className="mb-7">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Cadastro de clientes</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Preencha seus dados</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">Informe seus dados corretamente e envie os documentos solicitados. Os arquivos serão recebidos em ambiente privado e não ficarão visíveis para outros clientes.</p>
      </header>

      <form onSubmit={enviar} className="space-y-5">
        <section className="cartao space-y-4 p-4 sm:p-6">
          <div><h2 className="text-base font-bold">1. Dados pessoais</h2><p className="mt-1 text-xs text-faint">Os campos com * são obrigatórios.</p></div>
          <Campo label="Nome completo" value={campos.nome} onChange={(v) => alterar("nome", v)} placeholder="Seu nome completo" />
          <Campo label="Telefone / WhatsApp" value={campos.telefone} onChange={(v) => alterar("telefone", v)} type="tel" placeholder="(00) 00000-0000" />
        </section>

        <section className="cartao space-y-4 p-4 sm:p-6">
          <div><h2 className="text-base font-bold">2. Endereço residencial</h2><p className="mt-1 text-xs text-faint">Informe o endereço completo onde reside.</p></div>
          <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
            <div>
              <Campo label="CEP" value={campos.cep} onChange={alterarCep} placeholder="00000-000" maxLength={9} inputMode="numeric" />
              <p className="mt-1.5 text-xs text-faint" aria-live="polite">
                {consultaCep === "loading" ? "Consultando CEP…" : consultaCep === "success" ? "Endereço preenchido automaticamente. Confira os dados." : consultaCep === "not-found" ? "CEP não encontrado. Confira o número ou preencha o endereço manualmente." : consultaCep === "error" ? "Não foi possível consultar o CEP agora. Você pode preencher o endereço manualmente." : "Digite os 8 números do CEP para preencher o endereço automaticamente."}
              </p>
            </div>
            <Campo label="Rua / Avenida" value={campos.logradouro} onChange={(v) => alterar("logradouro", v)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Número" value={campos.numero} onChange={(v) => alterar("numero", v)} />
            <Campo label="Complemento" value={campos.complemento} onChange={(v) => alterar("complemento", v)} required={false} />
            <Campo label="Bairro" value={campos.bairro} onChange={(v) => alterar("bairro", v)} />
            <Campo label="Cidade" value={campos.cidade} onChange={(v) => alterar("cidade", v)} />
            <Campo label="Estado (UF)" value={campos.uf} onChange={(v) => alterar("uf", v.toUpperCase().slice(0, 2))} placeholder="CE" />
          </div>
        </section>

        <section className="cartao space-y-4 p-4 sm:p-6">
          <div><h2 className="text-base font-bold">3. Contato de dois familiares</h2><p className="mt-1 text-xs text-faint">Informe pessoas que possam ser contatadas em caso de necessidade.</p></div>
          <div className="rounded-xl border border-line bg-panel2 p-3">
            <p className="mb-3 text-sm font-semibold">Familiar 1</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo label="Nome completo" value={campos.familiar1Nome} onChange={(v) => alterar("familiar1Nome", v)} />
              <Campo label="Telefone" value={campos.familiar1Telefone} onChange={(v) => alterar("familiar1Telefone", v)} type="tel" />
              <div className="sm:col-span-2"><Campo label="Parentesco" value={campos.familiar1Parentesco} onChange={(v) => alterar("familiar1Parentesco", v)} required={false} placeholder="Ex.: irmão, mãe, tia" /></div>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-panel2 p-3">
            <p className="mb-3 text-sm font-semibold">Familiar 2</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo label="Nome completo" value={campos.familiar2Nome} onChange={(v) => alterar("familiar2Nome", v)} />
              <Campo label="Telefone" value={campos.familiar2Telefone} onChange={(v) => alterar("familiar2Telefone", v)} type="tel" />
              <div className="sm:col-span-2"><Campo label="Parentesco" value={campos.familiar2Parentesco} onChange={(v) => alterar("familiar2Parentesco", v)} required={false} placeholder="Ex.: irmão, pai, prima" /></div>
            </div>
          </div>
        </section>

        <section className="cartao space-y-4 p-4 sm:p-6">
          <div><h2 className="text-base font-bold">4. Documentos e fotografias</h2><p className="mt-1 text-xs text-faint">Imagens em JPG, PNG ou WEBP. O comprovante também pode ser PDF. Limite de 10 MB por arquivo e 30 MB no total.</p></div>
          {TIPOS.map(({ tipo, label, ajuda, accept }) => (
            <label key={tipo} className="block rounded-xl border border-line bg-panel2 p-3.5 transition-colors hover:border-line2">
              <span className="flex items-center gap-2 text-sm font-semibold"><FileImage size={16} className="text-accent" />{label} *</span>
              <span className="mt-1 block text-xs leading-relaxed text-faint">{ajuda}</span>
              <span className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-line2 px-3 py-2 text-xs font-semibold text-muted"><UploadCloud size={14} /> Selecionar arquivo</span>
                <span className="min-w-0 break-all text-xs text-accent">{arquivos[tipo]?.name ?? "Nenhum arquivo selecionado"}</span>
              </span>
              <input className="sr-only" type="file" accept={accept} required={!arquivos[tipo]} onChange={(e) => selecionar(tipo, e)} />
            </label>
          ))}
        </section>

        <section className="cartao space-y-3 p-4 sm:p-6">
          <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-positive" /><h2 className="text-base font-bold">5. Privacidade e autorização</h2></div>
          <p className="text-xs leading-relaxed text-muted">Ao enviar este formulário, você declara que os dados e documentos fornecidos são verdadeiros e autoriza seu uso para identificação, análise cadastral e avaliação da solicitação de crédito. As informações serão acessíveis somente à equipe responsável, não serão exibidas a outros clientes e os documentos ficarão em armazenamento privado. Não utilizamos reconhecimento facial automatizado. Você pode solicitar informações sobre o tratamento dos seus dados pelo canal de atendimento da empresa.</p>
          <label className="flex items-start gap-3 rounded-xl border border-line bg-panel2 p-3 text-sm leading-relaxed">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#8593ff]" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} />
            <span>Li o aviso acima, confirmo que os dados são verdadeiros e autorizo o tratamento para as finalidades informadas. *</span>
          </label>
        </section>

        {/* Campo-isca anti-robô, mantido fora da área visível. */}
        <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
          <label>Não preencha<input name="website" tabIndex={-1} autoComplete="off" /></label>
        </div>

        {erro ? <p role="alert" className="rounded-xl border border-negative/40 bg-negative/10 px-3 py-2.5 text-sm text-[#ff9aa8]">{erro}</p> : null}
        <button type="submit" disabled={enviando} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#9aa6ff] to-[#6f7df5] px-5 py-3.5 text-sm font-bold text-[#0a0f2a] shadow-[0_8px_24px_-8px_rgba(133,147,255,0.55)] transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
          {enviando ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> Enviando documentos…</> : <><FileText size={16} /> Enviar cadastro</>}
        </button>
        <p className="text-center text-[11px] text-faint">Não feche esta página enquanto os documentos estiverem sendo enviados.</p>
      </form>
    </main>
  );
}
