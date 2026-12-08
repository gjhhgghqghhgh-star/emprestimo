import { FormAuth } from "@/components/form-auth";

export const metadata = { title: "Entrar · Controle de Empréstimos" };

export default function LoginPage() {
  return <FormAuth modo="login" />;
}
