# Cadastro público de clientes

O formulário público fica em `/cadastro`. A área `/cadastros` fica dentro do painel normal do site e exige o login da mesma conta que recebe os cadastros. Não existe uma segunda conta administrativa.

## O que coleta

- Nome e telefone.
- Endereço residencial completo.
- Dois contatos familiares (nome, telefone e parentesco opcional).
- Comprovante de residência.
- RG frente e verso.
- Foto da frente da residência.
- Foto da pessoa segurando o RG.
- Confirmação de leitura do aviso de privacidade e autorização para as finalidades informadas.

Os envios ficam em tabelas próprias e não criam automaticamente um cliente financeiro ou contrato. A equipe pode conferir os dados antes de cadastrar a pessoa na área Clientes.

## Configuração obrigatória antes de publicar

### 1. Aplicar a migração no Supabase

No Supabase, abra **SQL Editor** e execute o conteúdo completo de:

`supabase/migrations/202612210001_cadastros_publicos.sql`

A migração cria as tabelas `cadastros_publicos` e `cadastros_arquivos`, ativa RLS sem políticas públicas e cria o bucket privado `cadastros-clientes`.

### 2. Configurar variáveis na Vercel

Em **Project → Settings → Environment Variables**, configure:

- `CADASTRO_ACCOUNT_EMAIL`: e-mail exato da sua conta normal de acesso ao site (a mesma usada para entrar e gerenciar clientes/contratos). Não crie uma conta administrativa separada. Os formulários recebidos ficam vinculados a essa conta.
- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: chave secreta de serviço do Supabase. **Nunca** use o prefixo `NEXT_PUBLIC_` nesta chave.
- `NEXT_PUBLIC_SUPABASE_URL`: URL do mesmo projeto Supabase.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: chave pública/anon do mesmo projeto Supabase.

A chave de serviço é usada somente no servidor para criar URLs temporárias e acessar o bucket privado. O navegador recebe apenas tokens de upload assinados e limitados aos arquivos daquele envio.

Depois de salvar as variáveis, faça um novo deploy na Vercel.

## Links

- Formulário para enviar aos clientes: `https://SEU-DOMINIO/cadastro`
- Área de cadastros recebidos dentro do painel: `https://SEU-DOMINIO/cadastros`

## Limites e proteção

- Comprovante: PDF, JPG, PNG ou WEBP.
- RG, foto da residência e selfie com RG: JPG, PNG ou WEBP.
- Máximo de 10 MB por arquivo e 30 MB no total.
- O bucket é privado. A área administrativa gera links de download com validade de 60 segundos após verificar a sessão e a propriedade do cadastro.
- Há campo-isca anti-robô e limitação básica de tentativas por IP no processo de início do cadastro.

## Privacidade e LGPD

Este formulário coleta documentos de identidade, endereço, fotografia facial e dados de familiares. Antes de divulgar o link, o responsável pelo negócio deve revisar o aviso exibido no formulário, informar um canal de contato para solicitações dos titulares, definir e documentar a base legal aplicável, os prazos de retenção e o procedimento de exclusão/atendimento aos direitos dos titulares. O texto atual é um aviso inicial de finalidade, não substitui uma política de privacidade revisada juridicamente.

Não use a foto segurando o documento para reconhecimento facial automatizado. Restrinja o acesso à conta administrativa responsável e não compartilhe os links de download.
