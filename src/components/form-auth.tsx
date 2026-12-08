"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Btn, Field, Input } from "@/components/ui";
import { api } from "@/lib/ui-helpers";

export function FormAuth({ modo }: { modo: "login" | "cadastro" }) {
  const router = useRouter();
  const cadastro = modo === "cadastro";
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await api(cadastro ? "/api/auth/cadastro" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ nome, email, senha }),
      });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setErro((err as Error).message);
      setEnviando(false);
    }
  }

  return (
    <div>
      <div className="mb-8 flex items-center gap-3 lg:hidden">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#a3adff] to-[#6371f0] text-sm font-extrabold text-[#0a0f2a]">
          R$
        </span>
        <span className="text-[15px] font-bold tracking-tight">Controle de Empréstimos</span>
      </div>

      <h1 className="text-3xl font-extrabold tracking-tight">{cadastro ? "Crie sua conta" : "Entre na sua conta"}</h1>
      <p className="mt-2 text-sm text-muted">
        {cadastro
          ? "Seus clientes, contratos e pagamentos ficam salvos só na sua conta."
          : "Acesse seus contratos, clientes e pagamentos."}
      </p>

      <form onSubmit={enviar} className="mt-8 space-y-4" noValidate>
        {cadastro ? (
          <Field label="Nome">
            <Input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required placeholder="Como você se chama" />
          </Field>
        ) : null}
        <Field label="E-mail">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            placeholder="voce@email.com"
          />
        </Field>
        <Field label="Senha" hint={cadastro ? "Mínimo de 8 caracteres." : undefined}>
          <div className="relative">
            <Input
              type={ver ? "text" : "password"}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete={cadastro ? "new-password" : "current-password"}
              required
              className="!pr-11"
              placeholder="Sua senha"
            />
            <button
              type="button"
              onClick={() => setVer((v) => !v)}
              aria-label={ver ? "Ocultar senha" : "Mostrar senha"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-faint transition-colors hover:text-ink"
            >
              {ver ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        {erro ? (
          <p role="alert" className="rounded-xl border border-negative/40 bg-negative/10 px-3 py-2.5 text-sm text-[#ff9aa8]">
            {erro}
          </p>
        ) : null}

        <Btn type="submit" variant="primary" carregando={enviando} className="w-full !py-3">
          {cadastro ? "Criar conta" : "Entrar"}
        </Btn>
      </form>

      <p className="mt-6 text-sm text-muted">
        {cadastro ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link href={cadastro ? "/login" : "/cadastro"} className="font-semibold text-accent hover:underline">
          {cadastro ? "Entrar" : "Criar conta"}
        </Link>
      </p>
    </div>
  );
}
