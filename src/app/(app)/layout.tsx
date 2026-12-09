import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ToastProvider } from "@/components/ui";
import { obterUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const usuario = await obterUsuario();
  if (!usuario) redirect("/login");

  return (
    <ToastProvider>
      <AppShell usuario={{ nome: usuario.nome, email: usuario.email }}>{children}</AppShell>
    </ToastProvider>
  );
}
