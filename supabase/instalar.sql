-- =====================================================================
-- Fornecedores, Contratos e Despesas de TI · Grupo Zerbini — instalação (v1.1.0)
-- Roda no projeto Supabase do sistema de Compras (ypegracrmbiuvvhlxzyh),
-- em tabelas próprias (prefixo gf_). Rode uma vez, inteiro, no SQL Editor.
--
-- Acesso: e-mail + senha forte + código do app autenticador (MFA TOTP do Supabase).
-- Sem a segunda etapa confirmada (aal2) nos últimos 7 dias, gf_email() fica vazio
-- e o banco não mostra nem deixa gravar nada. Só entra quem está em gf_membros.
-- A fila de e-mails é a do Compras (fc_emails / função enviar-emails).
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;

-- ---------- quem está acessando ----------
-- segunda etapa (autenticador) confirmada nesta sessão, há no máximo 7 dias
create or replace function public.gf_mfa_ok() returns boolean language sql stable set search_path = '' as $$
  select auth.uid() is not null
     and coalesce(auth.jwt()->>'aal', '') = 'aal2'
     and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr') = 'array' then auth.jwt()->'amr' else '[]'::jsonb end) e
                 where e->>'method' = 'totp' and to_timestamp((e->>'timestamp')::double precision) > now() - interval '7 days') $$;

create or replace function public.gf_email() returns text language sql stable set search_path = '' as
$$ select case when public.gf_mfa_ok() then lower(coalesce(auth.jwt()->>'email', '')) else '' end $$;

create or replace function public.gf_hoje() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create or replace function public.gf_esc(t text) returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(replace(coalesce(t,''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;') $$;

create or replace function public.gf_brl(v numeric) returns text language sql immutable set search_path = '' as $$
  select 'R$ ' || replace(replace(replace(to_char(coalesce(v,0), 'FM999G999G999G990D00'), ',', '#'), '.', ','), '#', '.') $$;

-- ---------- equipe e configuração ----------
create table public.gf_membros (
  email text primary key check (email = lower(btrim(email)) and email like '%@%'),
  nome text not null default '',
  papel text not null default 'leitura' check (papel in ('admin','gestor','financeiro','diretoria','leitura')),
  ativo boolean not null default true,
  recebe_email boolean not null default true,
  criado_em timestamptz not null default now()
);
insert into public.gf_membros (email, nome, papel) values ('daniel.zerloti@grupozerbini.com.br', 'Daniel Zerloti', 'admin');

create table public.gf_config (chave text primary key, valor jsonb not null);
insert into public.gf_config values
  ('site_url', '"https://fornecedores-ti.grupozerbini.com.br"'),
  ('empresas', '[]'),
  ('centros_custo', '["TI - Infraestrutura","TI - Sistemas","TI - Suporte","Administrativo","Comercial","Financeiro","Logística"]'),
  ('categorias', '["Software / SaaS","Licenças","Cloud / Hospedagem","Links e Telefonia","Outsourcing de impressão","Suporte e manutenção","Hardware / Locação","Segurança","Consultoria","Outros"]'),
  ('tolerancia_reajuste', '2'),
  ('dias_receber_antes', '5'),
  ('emails_relatorio', '[]'),
  ('feriados', '[]');

create or replace function public.gf_cfg(p text) returns jsonb language sql stable security definer set search_path = public as
$$ select valor from gf_config where chave = p $$;

create or replace function public.gf_papel() returns text language sql stable security definer set search_path = public as
$$ select coalesce((select papel from gf_membros where email = public.gf_email() and ativo and public.gf_email() <> ''), '') $$;

create or replace function public.gf_pode(p_acao text) returns boolean language sql stable security definer set search_path = public as $$
  select case p_acao
    when 'ler'        then public.gf_papel() <> ''
    when 'cadastro'   then public.gf_papel() in ('admin','gestor')
    when 'fatura'     then public.gf_papel() in ('admin','gestor','financeiro')
    when 'orcamento'  then public.gf_papel() in ('admin','gestor','financeiro')
    when 'aprovar'    then public.gf_papel() in ('admin','gestor')
    when 'pagar'      then public.gf_papel() in ('admin','financeiro')
    when 'admin'      then public.gf_papel() = 'admin'
    else false end $$;

-- ---------- cadastros ----------
create table public.gf_fornecedores (
  id bigint generated always as identity primary key,
  razao_social text not null check (btrim(razao_social) <> ''),
  nome_fantasia text not null default '',
  cnpj text not null default '' check (cnpj ~ '^([0-9]{14})?$'),
  categoria text not null default '',
  site text not null default '',
  responsavel_interno text not null default '',
  contatos jsonb not null default '[]' check (jsonb_typeof(contatos) = 'array'),
  critico boolean not null default false,
  ativo boolean not null default true,
  observacoes text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index gf_fornecedores_cnpj on public.gf_fornecedores (cnpj) where cnpj <> '';

create table public.gf_avaliacoes (
  id bigint generated always as identity primary key,
  fornecedor_id bigint not null references public.gf_fornecedores on delete cascade,
  data date not null default public.gf_hoje(),
  qualidade int not null check (qualidade between 1 and 5),
  prazo int not null check (prazo between 1 and 5),
  suporte int not null check (suporte between 1 and 5),
  custo int not null check (custo between 1 and 5),
  comentario text not null default '',
  autor text not null default '',
  criado_em timestamptz not null default now()
);

create table public.gf_contratos (
  id bigint generated always as identity primary key,
  fornecedor_id bigint not null references public.gf_fornecedores on delete restrict,
  numero text not null default '',
  objeto text not null check (btrim(objeto) <> ''),
  categoria text not null default '',
  empresa text not null default '',
  centro_custo text not null default '',
  valor numeric(14,2) not null default 0 check (valor >= 0),          -- valor de cada cobrança
  periodicidade text not null default 'mensal' check (periodicidade in ('mensal','trimestral','semestral','anual','unico')),
  dia_vencimento int not null default 10 check (dia_vencimento between 1 and 31),
  inicio date not null,
  fim date,
  renovacao_automatica boolean not null default false,
  aviso_previo_dias int not null default 30 check (aviso_previo_dias >= 0),
  indice_reajuste text not null default 'IPCA' check (indice_reajuste in ('IPCA','IGP-M','INPC','Fixo','Sem reajuste')),
  mes_reajuste int check (mes_reajuste between 1 and 12),
  sla text not null default '',
  gestor_email text not null default '',
  status text not null default 'vigente' check (status in ('vigente','em_renovacao','encerrado','cancelado')),
  observacoes text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim is null or fim >= inicio)
);

-- reajustes, renegociações e aditivos (base do indicador de economia)
create table public.gf_alteracoes_valor (
  id bigint generated always as identity primary key,
  contrato_id bigint not null references public.gf_contratos on delete cascade,
  tipo text not null check (tipo in ('reajuste','renegociacao','aditivo')),
  data date not null default public.gf_hoje(),
  indice text not null default '',
  valor_anterior numeric(14,2) not null,
  valor_novo numeric(14,2) not null,
  observacoes text not null default '',
  autor text not null default '',
  criado_em timestamptz not null default now()
);

create table public.gf_faturas (
  id bigint generated always as identity primary key,
  fornecedor_id bigint not null references public.gf_fornecedores on delete restrict,
  contrato_id bigint references public.gf_contratos on delete set null,
  empresa text not null default '',
  centro_custo text not null default '',
  categoria text not null default '',
  competencia date not null check (extract(day from competencia) = 1),
  numero_nf text not null default '',
  valor numeric(14,2) check (valor is null or valor >= 0),        -- valor cobrado
  valor_previsto numeric(14,2),                                    -- valor pelo contrato
  emissao date,
  vencimento date not null,
  pago_em date,
  linha_digitavel text not null default '',
  status text not null default 'recebida' check (status in ('prevista','recebida','aprovada','paga','cancelada')),
  divergencia text not null default '',
  duplicada_de bigint,
  aprovado_por text not null default '',
  aprovado_em timestamptz,
  observacoes text not null default '',
  criado_por text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  parcela int,                                                     -- compra parcelada: número desta parcela
  parcelas int,                                                    -- total de parcelas
  grupo_parcelas uuid,                                             -- liga as parcelas da mesma compra
  check (status = 'prevista' or valor is not null),
  check ((parcela is null and parcelas is null) or (parcela between 1 and parcelas and parcelas between 2 and 120))
);
create index gf_faturas_comp on public.gf_faturas (competencia);
create unique index gf_faturas_prevista on public.gf_faturas (contrato_id, competencia) where status = 'prevista';
create index gf_faturas_grupo on public.gf_faturas (grupo_parcelas) where grupo_parcelas is not null;

create table public.gf_licencas (
  id bigint generated always as identity primary key,
  fornecedor_id bigint not null references public.gf_fornecedores on delete restrict,
  contrato_id bigint references public.gf_contratos on delete set null,
  produto text not null check (btrim(produto) <> ''),
  tipo text not null default 'Assinatura',
  contratadas int not null default 0 check (contratadas >= 0),
  utilizadas int not null default 0 check (utilizadas >= 0),
  custo_unitario numeric(14,2) not null default 0,               -- por licença, por mês
  empresa text not null default '',
  centro_custo text not null default '',
  responsavel text not null default '',
  ultima_revisao date,
  observacoes text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.gf_servicos (
  id bigint generated always as identity primary key,
  fornecedor_id bigint not null references public.gf_fornecedores on delete restrict,
  contrato_id bigint references public.gf_contratos on delete set null,
  nome text not null check (btrim(nome) <> ''),
  descricao text not null default '',
  criticidade text not null default 'media' check (criticidade in ('baixa','media','alta','critica')),
  disponibilidade_meta numeric(6,3),
  disponibilidade_real numeric(6,3),
  area_usuaria text not null default '',
  situacao text not null default 'operacional' check (situacao in ('operacional','degradado','fora','desativado')),
  observacoes text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.gf_orcamento (
  id bigint generated always as identity primary key,
  ano int not null check (ano between 2000 and 2100),
  mes int not null check (mes between 1 and 12),
  empresa text not null default '',
  centro_custo text not null default '',
  categoria text not null default '',
  valor numeric(14,2) not null default 0,
  unique (ano, mes, empresa, centro_custo, categoria)
);

create table public.gf_incidentes (
  id bigint generated always as identity primary key,
  fornecedor_id bigint not null references public.gf_fornecedores on delete restrict,
  servico_id bigint references public.gf_servicos on delete set null,
  contrato_id bigint references public.gf_contratos on delete set null,
  titulo text not null check (btrim(titulo) <> ''),
  descricao text not null default '',
  severidade text not null default 'media' check (severidade in ('baixa','media','alta','critica')),
  inicio timestamptz not null default now(),
  fim timestamptz,
  sla_violado boolean not null default false,
  chamado text not null default '',
  credito numeric(14,2) not null default 0,
  status text not null default 'aberto' check (status in ('aberto','resolvido')),
  observacoes text not null default '',
  criado_por text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- documentos (bucket privado "ti-fornecedores", caminho {entidade}/{id}/{arquivo})
create table public.gf_anexos (
  id bigint generated always as identity primary key,
  entidade text not null check (entidade in ('fornecedor','contrato','fatura','incidente')),
  entidade_id bigint not null,
  tipo text not null default 'outro' check (tipo in ('contrato','aditivo','boleto','nota_fiscal','comprovante','outro')),
  nome text not null,
  caminho text not null unique,
  tamanho bigint,
  mime text not null default '',
  enviado_por text not null default '',
  enviado_em timestamptz not null default now()
);
create index gf_anexos_ent on public.gf_anexos (entidade, entidade_id);

-- alertas gerados pelas automações (chave evita repetir o mesmo aviso)
create table public.gf_alertas (
  id bigint generated always as identity primary key,
  chave text not null unique,
  tipo text not null,
  nivel text not null default 'aviso' check (nivel in ('info','aviso','critico')),
  titulo text not null,
  detalhe text not null default '',
  entidade text not null default '',
  entidade_id bigint,
  criado_em timestamptz not null default now(),
  resolvido_em timestamptz,
  resolvido_por text not null default ''
);
create index gf_alertas_abertos on public.gf_alertas (criado_em desc) where resolvido_em is null;

create table public.gf_relatorios (
  id bigint generated always as identity primary key,
  referencia date not null unique,           -- mês do relatório (dia 1)
  dados jsonb not null,
  html text not null,
  gerado_em timestamptz not null default now()
);

create table public.gf_auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  quem text not null default '',
  tabela text not null,
  registro_id bigint,
  acao text not null,
  resumo text not null default '',
  antes jsonb,
  depois jsonb
);
create index gf_auditoria_quando on public.gf_auditoria (quando desc);
create index gf_auditoria_reg on public.gf_auditoria (tabela, registro_id);

-- ---------- gatilhos: data de alteração e auditoria ----------
create or replace function public.gf_tocar() returns trigger language plpgsql set search_path = '' as
$$ begin new.atualizado_em := now(); return new; end $$;

create or replace function public.gf_auditar() returns trigger language plpgsql security definer set search_path = public as $$
declare v_antes jsonb; v_depois jsonb; v_campos text; v_acao text := lower(tg_op); v_id bigint;
begin
  if tg_op in ('UPDATE','DELETE') then v_antes := to_jsonb(old) - 'atualizado_em'; end if;
  if tg_op in ('INSERT','UPDATE') then v_depois := to_jsonb(new) - 'atualizado_em'; end if;
  if tg_op = 'UPDATE' then
    if v_antes = v_depois then return null; end if;
    select string_agg(k, ', ' order by k) into v_campos from jsonb_object_keys(v_depois) k where v_depois->k is distinct from v_antes->k;
    if tg_table_name = 'gf_faturas' and v_depois->>'status' is distinct from v_antes->>'status' then
      v_acao := case v_depois->>'status' when 'aprovada' then 'aprovacao' when 'paga' then 'pagamento' when 'cancelada' then 'cancelamento' else 'update' end;
    end if;
  end if;
  v_id := coalesce((v_depois->>'id')::bigint, (v_antes->>'id')::bigint);
  insert into gf_auditoria (quem, tabela, registro_id, acao, resumo, antes, depois)
  values (coalesce(nullif(public.gf_email(), ''), 'sistema'), tg_table_name, v_id, v_acao,
          case when tg_op = 'UPDATE' then 'Campos: ' || coalesce(v_campos, '') else '' end, v_antes, v_depois);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['gf_fornecedores','gf_contratos','gf_faturas','gf_licencas','gf_servicos','gf_incidentes'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.gf_tocar()', t || '_tocar', t);
  end loop;
  foreach t in array array['gf_fornecedores','gf_avaliacoes','gf_contratos','gf_alteracoes_valor','gf_faturas','gf_licencas','gf_servicos',
                           'gf_orcamento','gf_incidentes','gf_anexos','gf_membros','gf_config'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.gf_auditar()', t || '_auditar', t);
  end loop;
end $$;

-- ---------- e-mails (fila do Compras) ----------
create or replace function public.gf_email_html(p_titulo text, p_intro text, p_corpo text, p_link text default null) returns text
language sql stable security definer set search_path = public as $$
  select '<div style="background:#f3f4f8;padding:24px 12px;font-family:Segoe UI,Arial,sans-serif;color:#1f2233">'
  || '<div style="max-width:620px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e3e4ec">'
  || '<div style="height:4px;background:linear-gradient(90deg,#4be0db,#212f96,#f9518d);background-color:#212f96"></div>'
  || '<div style="padding:22px 26px">'
  || '<div style="font-size:12px;color:#6b7085;margin-bottom:6px">Fornecedores e Despesas de TI · Grupo Zerbini</div>'
  || '<h2 style="margin:0 0 8px;font-size:19px;color:#16215e">' || public.gf_esc(p_titulo) || '</h2>'
  || '<p style="margin:0 0 14px;font-size:14px;color:#3b4255">' || public.gf_esc(p_intro) || '</p>'
  || coalesce(p_corpo, '')
  || '<p style="margin:18px 0 0"><a href="' || public.gf_esc(coalesce(public.gf_cfg('site_url')#>>'{}', '') || coalesce(p_link, ''))
  || '" style="display:inline-block;background:#212f96;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:8px;font-size:14px">Abrir no sistema</a></p>'
  || '</div></div></div>' $$;

create or replace function public.gf_destinatarios(p_papeis text[], p_extra text default null) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct e), '{}') from (
    select email e from gf_membros where ativo and recebe_email and papel = any(p_papeis)
    union select lower(btrim(p_extra)) where coalesce(btrim(p_extra), '') like '%@%') x $$;

create or replace function public.gf_enviar(p_para text[], p_assunto text, p_html text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(array_length(p_para, 1), 0) = 0 then return; end if;
  if to_regclass('public.fc_emails') is null then return; end if;
  execute 'insert into public.fc_emails (tipo, destinatarios, assunto, html) values ($1, $2, $3, $4)'
    using 'gf_ti', p_para, left(p_assunto, 200), p_html;
end $$;

-- cria o alerta uma vez só (pela chave) e avisa por e-mail quem deve saber
create or replace function public.gf_alerta(p_chave text, p_tipo text, p_nivel text, p_titulo text, p_detalhe text,
  p_entidade text, p_entidade_id bigint, p_para text[], p_link text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into gf_alertas (chave, tipo, nivel, titulo, detalhe, entidade, entidade_id)
  values (p_chave, p_tipo, p_nivel, p_titulo, coalesce(p_detalhe, ''), coalesce(p_entidade, ''), p_entidade_id)
  on conflict (chave) do nothing returning id into v_id;
  if v_id is null then return false; end if;
  perform public.gf_enviar(p_para, '[TI] ' || p_titulo,
    public.gf_email_html(p_titulo, coalesce(p_detalhe, ''), '', coalesce(p_link, '#alertas')));
  return true;
end $$;

-- ---------- faturas: duplicidade, divergência de valor e aprovação ----------
create or replace function public.gf_valor_contrato(p_contrato bigint, p_comp date) returns numeric
language sql stable security definer set search_path = public as $$
  select c.valor from gf_contratos c where c.id = p_contrato $$;

create or replace function public.gf_fatura_antes() returns trigger language plpgsql security definer set search_path = public as $$
declare v_tol numeric := coalesce((public.gf_cfg('tolerancia_reajuste')#>>'{}')::numeric, 0); v_dup bigint; v_papel text := public.gf_papel();
        v_sistema boolean := public.gf_email() = '';
begin
  new.numero_nf := btrim(coalesce(new.numero_nf, ''));
  if new.contrato_id is not null and new.valor_previsto is null then new.valor_previsto := public.gf_valor_contrato(new.contrato_id, new.competencia); end if;
  -- fluxo: prevista → recebida → aprovada → paga (ou cancelada)
  if tg_op = 'UPDATE' and new.status is distinct from old.status and not v_sistema then
    if new.status = 'aprovada' then
      if v_papel not in ('admin','gestor') then raise exception 'Só o gestor de TI ou o administrador aprova faturas'; end if;
      if old.status <> 'recebida' then raise exception 'Só faturas recebidas podem ser aprovadas'; end if;
      new.aprovado_por := public.gf_email(); new.aprovado_em := now();
    elsif new.status = 'paga' then
      if v_papel not in ('admin','financeiro') then raise exception 'Só o Financeiro registra pagamentos'; end if;
      if old.status <> 'aprovada' then raise exception 'A fatura precisa ser aprovada antes do pagamento'; end if;
      if new.pago_em is null then new.pago_em := public.gf_hoje(); end if;
    elsif new.status = 'recebida' and old.status not in ('prevista','aprovada') then
      raise exception 'Mudança de situação inválida';
    end if;
  end if;
  if tg_op = 'INSERT' and new.status in ('aprovada','paga') and not v_sistema then raise exception 'Lance a fatura como recebida e depois aprove'; end if;
  if new.status <> 'paga' then new.pago_em := null; end if;
  if new.status not in ('aprovada','paga') then new.aprovado_por := ''; new.aprovado_em := null; end if;
  -- duplicidade: mesma NF do mesmo fornecedor (e mesma parcela), ou mesmo contrato/competência/valor.
  -- Parcelas diferentes da mesma compra podem ter a mesma NF.
  if new.status not in ('prevista','cancelada') then
    select f.id into v_dup from gf_faturas f
     where f.id < new.id and f.status not in ('prevista','cancelada')
       and coalesce(f.parcela, 0) = coalesce(new.parcela, 0)
       and (
       (new.numero_nf <> '' and f.fornecedor_id = new.fornecedor_id and f.numero_nf = new.numero_nf)
       or (new.contrato_id is not null and f.contrato_id = new.contrato_id and f.competencia = new.competencia and f.valor = new.valor))
     order by f.id limit 1;
    new.duplicada_de := v_dup;
  else new.duplicada_de := null; end if;
  -- aumento de valor acima do contratado
  if new.valor is not null and new.valor_previsto is not null and new.valor_previsto > 0
     and new.valor > new.valor_previsto * (1 + v_tol / 100) then
    new.divergencia := 'Cobrado ' || public.gf_brl(new.valor) || ' contra ' || public.gf_brl(new.valor_previsto) || ' do contrato (+'
      || to_char(round((new.valor / new.valor_previsto - 1) * 100, 1), 'FM990D0') || '%)';
  else new.divergencia := ''; end if;
  return new;
end $$;
create trigger gf_fatura_antes before insert or update on public.gf_faturas for each row execute function public.gf_fatura_antes();

create or replace function public.gf_fatura_depois() returns trigger language plpgsql security definer set search_path = public as $$
declare v_forn text; v_gestor text;
begin
  select coalesce(nullif(nome_fantasia, ''), razao_social) into v_forn from gf_fornecedores where id = new.fornecedor_id;
  select gestor_email into v_gestor from gf_contratos where id = new.contrato_id;
  if new.duplicada_de is not null and (tg_op = 'INSERT' or old.duplicada_de is distinct from new.duplicada_de) then
    perform public.gf_alerta('dup:' || new.id || ':' || new.duplicada_de, 'duplicada', 'critico',
      'Possível fatura duplicada · ' || v_forn,
      'A fatura #' || new.id || ' (NF ' || coalesce(nullif(new.numero_nf, ''), 's/n') || ', ' || public.gf_brl(new.valor)
        || ') parece repetir a fatura #' || new.duplicada_de || '.', 'fatura', new.id,
      public.gf_destinatarios(array['admin','gestor','financeiro'], v_gestor), '#faturas');
  end if;
  if new.divergencia <> '' and (tg_op = 'INSERT' or old.divergencia is distinct from new.divergencia) then
    perform public.gf_alerta('div:' || new.id || ':' || coalesce(new.valor::text, ''), 'divergencia', 'critico',
      'Valor acima do contratado · ' || v_forn,
      'Fatura #' || new.id || ' de ' || to_char(new.competencia, 'MM/YYYY') || ': ' || new.divergencia || '.', 'fatura', new.id,
      public.gf_destinatarios(array['admin','gestor'], v_gestor), '#faturas');
  end if;
  return null;
end $$;
create trigger gf_fatura_depois after insert or update on public.gf_faturas for each row execute function public.gf_fatura_depois();

-- reajuste/renegociação registrado atualiza o valor do contrato
create or replace function public.gf_alteracao_valor() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.autor := coalesce(nullif(public.gf_email(), ''), new.autor);
  update gf_contratos set valor = new.valor_novo where id = new.contrato_id;
  -- previsões ainda não lançadas passam a usar o valor novo
  update gf_faturas set valor_previsto = new.valor_novo where contrato_id = new.contrato_id and status = 'prevista' and competencia >= date_trunc('month', new.data)::date;
  return new;
end $$;
create trigger gf_alteracao_valor before insert on public.gf_alteracoes_valor for each row execute function public.gf_alteracao_valor();

-- ---------- previsão de faturas ----------
-- cria as faturas previstas do mês para cada contrato ativo (uma por contrato/competência)
create or replace function public.gf_gerar_previsoes(p_mes date default null) returns int
language plpgsql security definer set search_path = public as $$
declare v_mes date := date_trunc('month', coalesce(p_mes, public.gf_hoje()))::date; v_n int;
begin
  if public.gf_email() <> '' and not public.gf_pode('fatura') then raise exception 'Sem permissão'; end if;
  insert into gf_faturas (fornecedor_id, contrato_id, empresa, centro_custo, categoria, competencia, valor_previsto, vencimento, status, criado_por)
  select c.fornecedor_id, c.id, c.empresa, c.centro_custo, c.categoria, v_mes, c.valor,
         make_date(extract(year from v_mes)::int, extract(month from v_mes)::int,
                   least(c.dia_vencimento, extract(day from (v_mes + interval '1 month - 1 day'))::int)),
         'prevista', 'automação'
    from gf_contratos c
   where c.status in ('vigente','em_renovacao') and c.periodicidade <> 'unico' and c.valor > 0
     and date_trunc('month', c.inicio) <= v_mes
     and (c.fim is null or c.fim >= v_mes or c.renovacao_automatica)
     and mod(((extract(year from v_mes) - extract(year from c.inicio)) * 12 + extract(month from v_mes) - extract(month from c.inicio))::int,
             case c.periodicidade when 'mensal' then 1 when 'trimestral' then 3 when 'semestral' then 6 else 12 end) = 0
     and not exists (select 1 from gf_faturas f where f.contrato_id = c.id and f.competencia = v_mes and f.status <> 'cancelada')
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---------- rotina diária (alertas) ----------
create or replace function public.gf_primeiro_dia_util(p_mes date) returns date language plpgsql stable security definer set search_path = public as $$
declare d date := date_trunc('month', p_mes)::date; f jsonb := coalesce(public.gf_cfg('feriados'), '[]');
begin
  while extract(isodow from d) > 5 or f ? to_char(d, 'YYYY-MM-DD') loop d := d + 1; end loop;
  return d;
end $$;

create or replace function public.gf_rotina(p_hoje date default null) returns json
language plpgsql security definer set search_path = public as $$
declare h date := coalesce(p_hoje, public.gf_hoje()); r record; v_dias int; n int := 0; v_prev int; v_receber int := coalesce((public.gf_cfg('dias_receber_antes')#>>'{}')::int, 5);
        v_fin text[] := public.gf_destinatarios(array['admin','financeiro']); v_ti text[] := public.gf_destinatarios(array['admin','gestor']);
begin
  if public.gf_email() <> '' and not public.gf_pode('admin') then raise exception 'Sem permissão'; end if;

  -- 1) previsão de faturas: mês atual (e o próximo a partir do dia 20)
  v_prev := public.gf_gerar_previsoes(h);
  if extract(day from h) >= 20 then v_prev := v_prev + public.gf_gerar_previsoes((date_trunc('month', h) + interval '1 month')::date); end if;

  -- 2) vencimento de faturas: 7, 3 e 1 dia antes
  for r in select f.*, coalesce(nullif(fo.nome_fantasia, ''), fo.razao_social) forn, c.gestor_email
             from gf_faturas f join gf_fornecedores fo on fo.id = f.fornecedor_id left join gf_contratos c on c.id = f.contrato_id
            where f.status in ('prevista','recebida','aprovada') and f.vencimento - h in (7, 3, 1) loop
    v_dias := r.vencimento - h;
    if public.gf_alerta('venc:' || r.id || ':' || v_dias, 'vencimento', case when v_dias = 1 then 'critico' else 'aviso' end,
         'Fatura vence em ' || v_dias || case when v_dias = 1 then ' dia' else ' dias' end || ' · ' || r.forn,
         public.gf_brl(coalesce(r.valor, r.valor_previsto)) || ', vencimento ' || to_char(r.vencimento, 'DD/MM/YYYY')
           || case r.status when 'prevista' then '. A fatura ainda não foi recebida.' when 'recebida' then '. Falta aprovar.' else '. Aprovada, aguardando pagamento.' end,
         'fatura', r.id, v_fin || public.gf_destinatarios(array['gestor'], r.gestor_email), '#faturas') then n := n + 1; end if;
  end loop;

  -- 3) fatura não recebida após a data prevista
  for r in select f.*, coalesce(nullif(fo.nome_fantasia, ''), fo.razao_social) forn, c.gestor_email
             from gf_faturas f join gf_fornecedores fo on fo.id = f.fornecedor_id left join gf_contratos c on c.id = f.contrato_id
            where f.status = 'prevista' and h >= f.vencimento - v_receber loop
    if public.gf_alerta('nrec:' || r.id, 'nao_recebida', case when h >= r.vencimento then 'critico' else 'aviso' end,
         'Fatura não recebida · ' || r.forn,
         'A cobrança de ' || to_char(r.competencia, 'MM/YYYY') || ' (' || public.gf_brl(r.valor_previsto) || ', vence em '
           || to_char(r.vencimento, 'DD/MM/YYYY') || ') ainda não chegou. Cobre o fornecedor.',
         'fatura', r.id, v_fin || public.gf_destinatarios(array['gestor'], r.gestor_email), '#faturas') then n := n + 1; end if;
  end loop;

  -- 4) renovação contratual: 90, 60 e 30 dias antes do fim
  for r in select c.*, coalesce(nullif(fo.nome_fantasia, ''), fo.razao_social) forn
             from gf_contratos c join gf_fornecedores fo on fo.id = c.fornecedor_id
            where c.status in ('vigente','em_renovacao') and c.fim is not null and c.fim - h in (90, 60, 30) loop
    v_dias := r.fim - h;
    if public.gf_alerta('renov:' || r.id || ':' || r.fim || ':' || v_dias, 'renovacao', case when v_dias = 30 then 'critico' else 'aviso' end,
         'Contrato termina em ' || v_dias || ' dias · ' || r.forn,
         r.objeto || ' termina em ' || to_char(r.fim, 'DD/MM/YYYY')
           || case when r.renovacao_automatica then '. Renova automaticamente se não for cancelado.' else '. Decida se renova, renegocia ou encerra.' end,
         'contrato', r.id, v_ti || public.gf_destinatarios(array['gestor'], r.gestor_email), '#contratos') then n := n + 1; end if;
  end loop;

  -- 5) prazo de cancelamento: fim menos o aviso prévio do contrato (avisa 30, 15, 7 dias antes e no dia)
  for r in select c.*, coalesce(nullif(fo.nome_fantasia, ''), fo.razao_social) forn, c.fim - c.aviso_previo_dias limite
             from gf_contratos c join gf_fornecedores fo on fo.id = c.fornecedor_id
            where c.status in ('vigente','em_renovacao') and c.fim is not null and c.aviso_previo_dias > 0
              and (c.fim - c.aviso_previo_dias) - h in (30, 15, 7, 0) loop
    v_dias := r.limite - h;
    if public.gf_alerta('canc:' || r.id || ':' || r.fim || ':' || v_dias, 'cancelamento', case when v_dias <= 7 then 'critico' else 'aviso' end,
         case when v_dias = 0 then 'Último dia para cancelar · ' else 'Prazo de cancelamento em ' || v_dias || ' dias · ' end || r.forn,
         r.objeto || ': aviso prévio de ' || r.aviso_previo_dias || ' dias. Para não renovar, comunique o fornecedor até '
           || to_char(r.limite, 'DD/MM/YYYY') || '.', 'contrato', r.id,
         v_ti || public.gf_destinatarios(array['gestor'], r.gestor_email), '#contratos') then n := n + 1; end if;
  end loop;

  -- 6) licenças ociosas (revisão mensal: um alerta por licença por mês)
  for r in select l.*, coalesce(nullif(fo.nome_fantasia, ''), fo.razao_social) forn from gf_licencas l join gf_fornecedores fo on fo.id = l.fornecedor_id
            where l.contratadas > l.utilizadas loop
    if public.gf_alerta('lic:' || r.id || ':' || to_char(h, 'YYYY-MM'), 'licenca_ociosa', 'aviso',
         (r.contratadas - r.utilizadas) || ' licenças sem uso · ' || r.produto,
         r.forn || ': ' || r.utilizadas || ' de ' || r.contratadas || ' em uso. Desperdício estimado de '
           || public.gf_brl((r.contratadas - r.utilizadas) * r.custo_unitario) || ' por mês.', 'licenca', r.id, v_ti, '#licencas') then n := n + 1; end if;
  end loop;
  for r in select l.* from gf_licencas l where l.ultima_revisao is null or l.ultima_revisao < h - 30 loop
    perform public.gf_alerta('licrev:' || r.id || ':' || to_char(h, 'YYYY-MM'), 'licenca_revisao', 'info',
      'Revisar uso · ' || r.produto, 'A contagem de licenças em uso não é atualizada há mais de 30 dias.', 'licenca', r.id, '{}', '#licencas');
  end loop;

  -- 7) resolve sozinho o que deixou de valer
  update gf_alertas a set resolvido_em = now(), resolvido_por = 'automação'
   where a.resolvido_em is null and (
     (a.tipo in ('vencimento','nao_recebida') and not exists (select 1 from gf_faturas f where f.id = a.entidade_id and f.status in ('prevista','recebida','aprovada')))
     or (a.tipo = 'nao_recebida' and exists (select 1 from gf_faturas f where f.id = a.entidade_id and f.status <> 'prevista'))
     or (a.tipo in ('renovacao','cancelamento') and not exists (select 1 from gf_contratos c where c.id = a.entidade_id and c.status in ('vigente','em_renovacao')
                                                                 and split_part(a.chave, ':', 3) = c.fim::text))
     or (a.tipo = 'licenca_ociosa' and not exists (select 1 from gf_licencas l where l.id = a.entidade_id and l.contratadas > l.utilizadas))
     or (a.tipo = 'licenca_revisao' and exists (select 1 from gf_licencas l where l.id = a.entidade_id and l.ultima_revisao >= h - 30))
     or (a.tipo in ('vencimento') and a.criado_em < now() - interval '15 days'));

  -- 8) relatório gerencial no primeiro dia útil do mês (do mês anterior)
  if h = public.gf_primeiro_dia_util(h) then perform public.gf_relatorio_mensal((date_trunc('month', h) - interval '1 month')::date, true); end if;

  return json_build_object('previsoes', v_prev, 'alertas', n);
end $$;

-- ---------- relatório gerencial ----------
create or replace function public.gf_relatorio_mensal(p_mes date, p_enviar boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_mes)::date; a date := date_trunc('year', p_mes)::date; d jsonb; v_html text; v_tops text; v_para text[];
begin
  if public.gf_email() <> '' and not public.gf_pode('ler') then raise exception 'Sem permissão'; end if;
  with fat as (select f.*, coalesce(f.valor, f.valor_previsto, 0) v from gf_faturas f where f.status <> 'cancelada')
  select jsonb_build_object(
    'mes', to_char(m, 'MM/YYYY'),
    'realizado_mes', coalesce((select sum(v) from fat where competencia = m), 0),
    'orcado_mes', coalesce((select sum(valor) from gf_orcamento where ano = extract(year from m) and mes = extract(month from m)), 0),
    'realizado_ano', coalesce((select sum(v) from fat where competencia between a and m), 0),
    'orcado_ano', coalesce((select sum(valor) from gf_orcamento where ano = extract(year from m) and mes <= extract(month from m)), 0),
    'mes_anterior', coalesce((select sum(v) from fat where competencia = (m - interval '1 month')::date), 0),
    'pagas_prazo', (select round(100.0 * count(*) filter (where pago_em <= vencimento) / nullif(count(*), 0), 1) from gf_faturas where status = 'paga' and competencia between a and m),
    'economia_ano', coalesce((select sum((valor_anterior - valor_novo) * 12) from gf_alteracoes_valor where tipo = 'renegociacao' and valor_novo < valor_anterior and data >= a), 0),
    'desperdicio_mes', coalesce((select sum((contratadas - utilizadas) * custo_unitario) from gf_licencas where contratadas > utilizadas), 0),
    'alertas_abertos', (select count(*) from gf_alertas where resolvido_em is null and nivel <> 'info'),
    'top', coalesce((select jsonb_agg(x order by x.total desc) from (
              select coalesce(nullif(fo.nome_fantasia, ''), fo.razao_social) nome, sum(fat.v) total
                from fat join gf_fornecedores fo on fo.id = fat.fornecedor_id where fat.competencia = m group by 1 order by 2 desc limit 5) x), '[]'))
  into d;
  select string_agg('<tr><td style="padding:6px 8px;border-bottom:1px solid #eef0f8">' || public.gf_esc(x->>'nome')
           || '</td><td style="padding:6px 8px;border-bottom:1px solid #eef0f8;text-align:right">' || public.gf_brl((x->>'total')::numeric) || '</td></tr>', '')
    into v_tops from jsonb_array_elements(d->'top') x;
  v_html := public.gf_email_html('Relatório gerencial de TI · ' || (d->>'mes'),
    'Resumo das despesas de TI do mês, comparado ao orçamento.',
    '<table style="width:100%;border-collapse:collapse;font-size:14px">'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Custo do mês</td><td style="padding:6px 8px;text-align:right;font-weight:700">' || public.gf_brl((d->>'realizado_mes')::numeric) || '</td></tr>'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Orçado no mês</td><td style="padding:6px 8px;text-align:right">' || public.gf_brl((d->>'orcado_mes')::numeric) || '</td></tr>'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Acumulado no ano</td><td style="padding:6px 8px;text-align:right;font-weight:700">' || public.gf_brl((d->>'realizado_ano')::numeric) || '</td></tr>'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Orçado no ano até o mês</td><td style="padding:6px 8px;text-align:right">' || public.gf_brl((d->>'orcado_ano')::numeric) || '</td></tr>'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Faturas pagas no prazo (ano)</td><td style="padding:6px 8px;text-align:right">' || coalesce((d->>'pagas_prazo') || '%', '—') || '</td></tr>'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Economia com renegociações (ano, anualizada)</td><td style="padding:6px 8px;text-align:right">' || public.gf_brl((d->>'economia_ano')::numeric) || '</td></tr>'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Desperdício com licenças sem uso (mês)</td><td style="padding:6px 8px;text-align:right">' || public.gf_brl((d->>'desperdicio_mes')::numeric) || '</td></tr>'
    || '<tr><td style="padding:6px 8px;color:#5d6584">Alertas em aberto</td><td style="padding:6px 8px;text-align:right">' || (d->>'alertas_abertos') || '</td></tr>'
    || '</table>'
    || case when v_tops is null then '' else '<h3 style="font-size:15px;color:#16215e;margin:18px 0 6px">Maiores fornecedores no mês</h3><table style="width:100%;border-collapse:collapse;font-size:14px">' || v_tops || '</table>' end,
    '#relatorios');
  insert into gf_relatorios (referencia, dados, html) values (m, d, v_html)
  on conflict (referencia) do update set dados = excluded.dados, html = excluded.html, gerado_em = now();
  if p_enviar then
    select array_agg(distinct e) into v_para from (
      select unnest(public.gf_destinatarios(array['admin','diretoria'])) e
      union select lower(x #>> '{}') from jsonb_array_elements(coalesce(public.gf_cfg('emails_relatorio'), '[]')) x) z where e like '%@%';
    perform public.gf_enviar(v_para, 'Relatório gerencial de TI · ' || (d->>'mes'), v_html);
  end if;
  return d::json;
end $$;

-- ---------- quem sou eu / administração ----------
create or replace function public.gf_eu() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('email', public.gf_email(), 'papel', public.gf_papel(),
    'nome', coalesce((select nullif(nome, '') from gf_membros where email = public.gf_email()), split_part(public.gf_email(), '@', 1)),
    'mfa', public.gf_mfa_ok()) $$;

-- celular perdido: o administrador apaga o autenticador da pessoa; no próximo login ela cadastra outro
create or replace function public.gf_mfa_resetar(p_email text) returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  if not public.gf_pode('admin') then raise exception 'Só o administrador pode zerar o autenticador'; end if;
  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email));
  if v_uid is null then raise exception 'Esta pessoa ainda não fez o primeiro acesso'; end if;
  delete from auth.mfa_factors where user_id = v_uid;
  insert into gf_auditoria (quem, tabela, acao, resumo) values (public.gf_email(), 'autenticador', 'reset', 'Autenticador zerado: ' || lower(btrim(p_email)));
end $$;

-- ---------- regras de acesso (RLS) ----------
do $$ declare t text; begin
  foreach t in array array['gf_membros','gf_config','gf_fornecedores','gf_avaliacoes','gf_contratos','gf_alteracoes_valor','gf_faturas',
                           'gf_licencas','gf_servicos','gf_orcamento','gf_incidentes','gf_anexos','gf_alertas','gf_relatorios','gf_auditoria'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.gf_pode(''ler''))', t || '_ler', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.gf_pode(''admin''))', t || '_apagar', t);
  end loop;
  -- cadastros de TI: admin e gestor
  foreach t in array array['gf_fornecedores','gf_avaliacoes','gf_contratos','gf_alteracoes_valor','gf_licencas','gf_servicos','gf_incidentes'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check (public.gf_pode(''cadastro''))', t || '_incluir', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.gf_pode(''cadastro'')) with check (public.gf_pode(''cadastro''))', t || '_alterar', t);
  end loop;
end $$;
create policy gf_faturas_incluir on public.gf_faturas for insert to authenticated with check (public.gf_pode('fatura'));
create policy gf_faturas_alterar on public.gf_faturas for update to authenticated using (public.gf_pode('fatura')) with check (public.gf_pode('fatura'));
create policy gf_orcamento_incluir on public.gf_orcamento for insert to authenticated with check (public.gf_pode('orcamento'));
create policy gf_orcamento_alterar on public.gf_orcamento for update to authenticated using (public.gf_pode('orcamento')) with check (public.gf_pode('orcamento'));
create policy gf_anexos_incluir on public.gf_anexos for insert to authenticated with check (public.gf_pode('fatura') and enviado_por = public.gf_email());
create policy gf_anexos_apagar2 on public.gf_anexos for delete to authenticated using (public.gf_pode('fatura') and enviado_por = public.gf_email());
create policy gf_alertas_alterar on public.gf_alertas for update to authenticated using (public.gf_pode('fatura')) with check (public.gf_pode('fatura'));
create policy gf_membros_incluir on public.gf_membros for insert to authenticated with check (public.gf_pode('admin'));
create policy gf_membros_alterar on public.gf_membros for update to authenticated using (public.gf_pode('admin')) with check (public.gf_pode('admin'));
create policy gf_config_incluir on public.gf_config for insert to authenticated with check (public.gf_pode('admin'));
create policy gf_config_alterar on public.gf_config for update to authenticated using (public.gf_pode('admin')) with check (public.gf_pode('admin'));
-- acesso pelo app (Data API): projetos novos do Supabase não liberam tabelas sozinhos;
-- a liberação é só para quem está logado, e as regras acima (RLS) decidem o que cada um vê e grava
grant usage on schema public to authenticated;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'gf\_%' loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
  for t in select sequence_name from information_schema.sequences where sequence_schema = 'public' and sequence_name like 'gf\_%' loop
    execute format('grant usage, select on sequence public.%I to authenticated', t);
  end loop;
end $$;
-- auditoria e relatórios só são gravados pelo sistema
revoke insert, update on public.gf_auditoria, public.gf_relatorios from authenticated;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'gf\_%' loop
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
  end loop;
end $$;

-- não deixa ninguém se tirar de admin sem deixar outro admin ativo
create or replace function public.gf_membros_guarda() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from gf_membros where papel = 'admin' and ativo) then raise exception 'Mantenha pelo menos um administrador ativo'; end if;
  return null;
end $$;
create trigger gf_membros_guarda after update or delete on public.gf_membros for each statement execute function public.gf_membros_guarda();

-- ---------- documentos ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('ti-fornecedores', 'ti-fornecedores', false, 20971520) on conflict (id) do nothing;
create policy gf_storage_ler on storage.objects for select to authenticated
  using (bucket_id = 'ti-fornecedores' and public.gf_pode('ler'));
create policy gf_storage_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'ti-fornecedores' and public.gf_pode('fatura'));
create policy gf_storage_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'ti-fornecedores' and public.gf_pode('fatura')
         and not exists (select 1 from public.gf_anexos a where a.caminho = name));

-- ---------- permissões das funções ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'gf\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname in ('gf_mfa_ok','gf_email','gf_hoje','gf_papel','gf_pode','gf_cfg','gf_eu','gf_gerar_previsoes','gf_rotina',
                     'gf_relatorio_mensal','gf_mfa_resetar','gf_esc','gf_brl') then
      execute format('grant execute on function %s to authenticated', f.sig);
    else
      execute format('revoke execute on function %s from authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ---------- agendamento: todo dia às 07:00 (Brasília) ----------
select cron.schedule('gf-rotina', '0 10 * * *', 'select public.gf_rotina()');
select public.gf_gerar_previsoes();
