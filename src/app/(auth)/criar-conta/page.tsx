import { FormAuth } from "@/components/form-auth";

export const metadata = { title: "Criar conta · Controle de Empréstimos" };

export default function CadastroPage() {
  return <FormAuth modo="cadastro" />;
}
