"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Sidebar, type UsuarioInfo } from "@/components/sidebar";

const CHAVE = "menu-lateral-aberto";

/** Menu lateral + conteúdo. Lembra se o menu estava oculto neste navegador. */
export function AppShell({ usuario, children }: { usuario: UsuarioInfo; children: ReactNode }) {
  const [aberta, setAberta] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(CHAVE) === "0") setAberta(false);
    } catch {
      /* navegador sem armazenamento: o menu começa aberto */
    }
  }, []);

  function alternar() {
    setAberta((v) => {
      const novo = !v;
      try {
        localStorage.setItem(CHAVE, novo ? "1" : "0");
      } catch {
        /* sem armazenamento: vale só nesta sessão */
      }
      return novo;
    });
  }

  return (
    <>
      <Sidebar usuario={usuario} aberta={aberta} onAlternar={alternar} />
      <div className={`min-h-dvh transition-[padding] duration-300 ease-out ${aberta ? "lg:pl-[16.5rem]" : "lg:pl-20"}`}>
        <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pr-6 lg:pt-8">
          {children}
        </main>
      </div>
    </>
  );
}
