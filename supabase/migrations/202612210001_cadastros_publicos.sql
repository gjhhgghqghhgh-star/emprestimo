-- Cadastro público de clientes: dados isolados por usuário e arquivos em bucket privado.
CREATE TABLE IF NOT EXISTS public.cadastros_publicos (
  id serial PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  nome varchar(160) NOT NULL,
  telefone varchar(40) NOT NULL,
  cep varchar(12) NOT NULL,
  logradouro varchar(180) NOT NULL,
  numero varchar(30) NOT NULL,
  complemento varchar(100),
  bairro varchar(100) NOT NULL,
  cidade varchar(100) NOT NULL,
  uf varchar(2) NOT NULL,
  familiar1_nome varchar(160) NOT NULL,
  familiar1_telefone varchar(40) NOT NULL,
  familiar1_parentesco varchar(60),
  familiar2_nome varchar(160) NOT NULL,
  familiar2_telefone varchar(40) NOT NULL,
  familiar2_parentesco varchar(60),
  status varchar(20) NOT NULL DEFAULT 'PENDENTE',
  consentimento_em timestamptz NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cadastros_arquivos (
  id serial PRIMARY KEY,
  cadastro_id integer NOT NULL REFERENCES public.cadastros_publicos(id) ON DELETE CASCADE,
  tipo varchar(32) NOT NULL,
  nome_original varchar(180) NOT NULL,
  mime_type varchar(80) NOT NULL,
  tamanho integer NOT NULL,
  storage_path text NOT NULL UNIQUE,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cadastros_publicos_usuario_idx ON public.cadastros_publicos(usuario_id);
CREATE INDEX IF NOT EXISTS cadastros_publicos_criado_idx ON public.cadastros_publicos(criado_em DESC);
CREATE INDEX IF NOT EXISTS cadastros_arquivos_cadastro_idx ON public.cadastros_arquivos(cadastro_id);

ALTER TABLE public.cadastros_publicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cadastros_arquivos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cadastros_publicos, public.cadastros_arquivos FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.cadastros_publicos_id_seq, public.cadastros_arquivos_id_seq FROM anon, authenticated;

-- Bucket privado: uploads apenas por URLs assinadas e leitura pelo backend autenticado.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'cadastros-clientes',
  'cadastros-clientes',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
