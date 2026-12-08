import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { ToastProvider } from "@/components/ui";
import { obterUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const usuario = await obterUsuario();
  if (!usuario) redirect("/login");

  return (
    <ToastProvider>
      <Sidebar usuario={{ nome: usuario.nome, email: usuario.email }} />
      <div className="min-h-dvh lg:pl-[16.5rem]">
        <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pr-6 lg:pt-8">
          {children}
        </main>
      </div>
    </ToastProvider>
  );
}
