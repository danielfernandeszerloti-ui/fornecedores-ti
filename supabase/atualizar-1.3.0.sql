-- =====================================================================
-- Fornecedores e Despesas de TI · v1.3.0 — integração com Solicitações de Compra
-- Os dois sistemas ficam no mesmo projeto Supabase.
--  · A TI usa só o Fornecedores: pede compras (fila normal do Financeiro no Compras)
--    e lança as faturas.
--  · O Financeiro usa só o Compras: aprova as compras da TI e vê as faturas de TI
--    aprovadas, abre boleto e NF, registra o pagamento e anexa o comprovante.
-- Rode uma vez, inteiro, no SQL Editor (depois do instalar.sql do Compras e do Fornecedores).
-- =====================================================================

-- ---------- 1. sessão do Fornecedores (senha + autenticador) vale no Compras ----------
create or replace function public.fc_2fa_ok() returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.gf_mfa_ok()
    or (public.fc_sessao() is not null and (
      public.fc_sessao_por_codigo()
      or exists (select 1 from fc_2fa where sessao = public.fc_sessao() and user_id = auth.uid()
                 and verificado_em > now() - interval '7 days')))) $$;

-- nome da equipe de TI aparece certo nas solicitações e e-mails do Compras
create or replace function public.gf_nome_compras() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(btrim(new.nome), '') <> '' then
    insert into fc_usuarios (email, nome) values (new.email, btrim(new.nome))
    on conflict (email) do update set nome = excluded.nome where fc_usuarios.nome = '';
  end if;
  return null;
end $$;
drop trigger if exists gf_nome_compras on public.gf_membros;
create trigger gf_nome_compras after insert or update of nome on public.gf_membros
  for each row execute function public.gf_nome_compras();
insert into public.fc_usuarios (email, nome)
  select email, btrim(nome) from public.gf_membros where btrim(nome) <> ''
on conflict (email) do update set nome = excluded.nome where fc_usuarios.nome = '';

-- ---------- 2. administrador e gestor de TI veem todas as compras do setor TI ----------
create or replace function public.fc_ve_ti(p_setor text) returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(p_setor, '') = 'TI' and public.gf_pode('cadastro') $$;

create or replace function public.fc_pode_ver(p_id bigint) returns boolean language sql stable security definer set search_path = public as $$
  select public.fc_ve_tudo() or exists (select 1 from fc_solicitacoes where id = p_id
    and (solicitante_email = public.fc_email() or public.fc_ve_ti(setor))) $$;

alter policy fc_sol_ler on public.fc_solicitacoes
  using (public.fc_ve_tudo() or solicitante_email = public.fc_email() or public.fc_ve_ti(setor));

-- ---------- 3. faturas de TI para o Financeiro ----------
create or replace function public.fc_ti_faturas() returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.ordem, x.vencimento, x.id), '[]'::json) from (
    select f.id, f.status, f.competencia, f.vencimento, f.valor, f.valor_previsto, f.numero_nf, f.emissao,
      f.linha_digitavel, f.empresa, f.centro_custo, f.categoria, f.pago_em, f.aprovado_por, f.aprovado_em,
      f.divergencia, f.duplicada_de, f.parcela, f.parcelas, f.observacoes, f.criado_em,
      coalesce(nullif(fo.nome_fantasia, ''), fo.razao_social) as fornecedor, fo.razao_social, fo.cnpj,
      coalesce(nullif(c.numero, ''), c.objeto) as contrato,
      coalesce((select nullif(m.nome, '') from gf_membros m where m.email = f.aprovado_por), f.aprovado_por) as aprovado_nome,
      case f.status when 'aprovada' then 0 when 'recebida' then 1 else 2 end as ordem,
      coalesce((select json_agg(json_build_object('id', a.id, 'tipo', a.tipo, 'nome', a.nome, 'caminho', a.caminho,
                 'tamanho', a.tamanho, 'mime', a.mime, 'enviado_em', a.enviado_em) order by a.id)
                from gf_anexos a where a.entidade = 'fatura' and a.entidade_id = f.id), '[]'::json) as anexos
    from gf_faturas f
    join gf_fornecedores fo on fo.id = f.fornecedor_id
    left join gf_contratos c on c.id = f.contrato_id
    where public.fc_eh_fin()
      and f.status in ('recebida', 'aprovada', 'paga')
      and (f.status <> 'paga' or f.pago_em >= (now() at time zone 'America/Sao_Paulo')::date - 400)
  ) x $$;

-- e-mail no padrão do Compras, com botão para a tela Faturas de TI
create or replace function public.fc_ti_email_html(p_titulo text, p_intro text, p_corpo text) returns text
language sql stable security definer set search_path = public as $$
  select '<div style="background:#f3f4f8;padding:24px 12px;font-family:Segoe UI,Arial,sans-serif;color:#1f2233">'
  || '<div style="max-width:620px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e3e4ec">'
  || '<div style="height:4px;background:linear-gradient(90deg,#4be0db,#212f96,#f9518d);background-color:#212f96"></div>'
  || '<div style="padding:22px 26px">'
  || '<div style="font-size:12px;color:#6b7085;margin-bottom:6px">Solicitações de Compra · Faturas de TI · Grupo Zerbini</div>'
  || '<h2 style="margin:0 0 8px;font-size:19px;color:#0f2c66">' || public.fc_esc(p_titulo) || '</h2>'
  || '<p style="margin:0 0 14px;font-size:14px;color:#3b4255">' || coalesce(p_intro, '') || '</p>'
  || coalesce(p_corpo, '')
  || '<p style="margin:18px 0 0"><a href="' || public.fc_esc(coalesce(public.fc_cfg('site_url')#>>'{}', '') || '/#v/faturasti')
  || '" style="display:inline-block;background:#212f96;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:8px;font-size:14px">Abrir Faturas de TI</a></p>'
  || '</div></div></div>' $$;

create or replace function public.fc_ti_linha(p_rotulo text, p_valor text) returns text language sql immutable set search_path = public as
$$ select case when coalesce(p_valor, '') = '' then '' else
  '<tr><td style="padding:4px 12px 4px 0;color:#6b7085;font-size:13px;white-space:nowrap">' || public.fc_esc(p_rotulo)
  || '</td><td style="padding:4px 0;font-size:14px;color:#1f2233">' || public.fc_esc(p_valor) || '</td></tr>' end $$;

-- quando a TI aprova uma fatura, o Financeiro recebe e-mail para pagar
create or replace function public.gf_fatura_financeiro() returns trigger language plpgsql security definer set search_path = public as $$
declare v_forn text; v_para text[] := public.fc_fin_emails();
begin
  if new.status <> 'aprovada' or (tg_op = 'UPDATE' and old.status = 'aprovada') then return null; end if;
  if coalesce(array_length(v_para, 1), 0) = 0 then return null; end if;
  select coalesce(nullif(nome_fantasia, ''), razao_social) into v_forn from gf_fornecedores where id = new.fornecedor_id;
  insert into fc_emails (tipo, destinatarios, assunto, html) values ('fc_ti_fatura', v_para,
    left('Fatura de TI para pagar: ' || v_forn || ' · ' || public.fc_brl(new.valor) || ' · vence ' || to_char(new.vencimento, 'DD/MM'), 200),
    public.fc_ti_email_html('Fatura de TI aprovada para pagamento',
      'A TI aprovou a fatura de <b>' || public.fc_esc(v_forn) || '</b>. O boleto e a nota fiscal estão na tela Faturas de TI.',
      '<table style="border-collapse:collapse">'
      || public.fc_ti_linha('Valor', public.fc_brl(new.valor))
      || public.fc_ti_linha('Vencimento', to_char(new.vencimento, 'DD/MM/YYYY'))
      || public.fc_ti_linha('Competência', to_char(new.competencia, 'MM/YYYY'))
      || public.fc_ti_linha('Nota fiscal', new.numero_nf)
      || public.fc_ti_linha('Parcela', case when new.parcela is not null then new.parcela || ' de ' || new.parcelas end)
      || public.fc_ti_linha('Empresa', new.empresa)
      || public.fc_ti_linha('Centro de custo', new.centro_custo)
      || '</table>'));
  return null;
end $$;
drop trigger if exists gf_fatura_financeiro on public.gf_faturas;
create trigger gf_fatura_financeiro after insert or update of status on public.gf_faturas
  for each row execute function public.gf_fatura_financeiro();

-- auditoria registra quem do Financeiro mexeu (as ações vêm pelo Compras, sem o autenticador)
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
  values (coalesce(nullif(public.gf_email(), ''), nullif(current_setting('gf.quem', true), ''), 'sistema'), tg_table_name, v_id, v_acao,
          case when tg_op = 'UPDATE' then 'Campos: ' || coalesce(v_campos, '') else '' end, v_antes, v_depois);
  return null;
end $$;

-- Financeiro registra o pagamento
create or replace function public.fc_ti_pagar(p_id bigint, p_data date, p_obs text default '') returns void
language plpgsql security definer set search_path = public as $$
declare f gf_faturas; v_forn text; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_quem text := public.fc_email();
begin
  if not public.fc_eh_fin() then raise exception 'Só o Financeiro registra pagamentos'; end if;
  select * into f from gf_faturas where id = p_id for update;
  if not found then raise exception 'Fatura não encontrada'; end if;
  if f.status <> 'aprovada' then raise exception 'Só faturas aprovadas pela TI podem ser pagas'; end if;
  if p_data is null then p_data := v_hoje; end if;
  if p_data > v_hoje then raise exception 'A data do pagamento não pode ser no futuro'; end if;
  perform set_config('gf.quem', v_quem, true);
  update gf_faturas set status = 'paga', pago_em = p_data,
    observacoes = case when btrim(coalesce(p_obs, '')) = '' then observacoes
                       else btrim(observacoes || E'\n' || 'Pagamento (' || public.fc_nome(v_quem) || '): ' || btrim(p_obs), E' \n') end
  where id = p_id;
  select coalesce(nullif(nome_fantasia, ''), razao_social) into v_forn from gf_fornecedores where id = f.fornecedor_id;
  perform public.gf_enviar(public.gf_destinatarios(array['admin','gestor']), '[TI] Fatura paga · ' || v_forn,
    public.gf_email_html('Fatura paga · ' || v_forn,
      public.fc_nome(v_quem) || ' registrou o pagamento da fatura #' || f.id || ' (' || public.gf_brl(f.valor) || ') em '
      || to_char(p_data, 'DD/MM/YYYY') || '.' || case when btrim(coalesce(p_obs, '')) <> '' then ' Observação: ' || btrim(p_obs) else '' end,
      '', '#faturas'));
end $$;

-- arquivos das faturas: o Financeiro abre boleto e NF e anexa o comprovante de pagamento
-- (caminho no bucket ti-fornecedores: fatura/{id}/{arquivo})
create or replace function public.fc_ti_fatura_do_caminho(p text) returns bigint language sql immutable set search_path = '' as
$$ select case when split_part(p, '/', 1) = 'fatura' and split_part(p, '/', 2) ~ '^[0-9]{1,15}$' then split_part(p, '/', 2)::bigint end $$;

create or replace function public.fc_ti_pode_ler(p_nome text) returns boolean language sql stable security definer set search_path = public as $$
  select public.fc_eh_fin() and exists (select 1 from gf_anexos a join gf_faturas f on f.id = a.entidade_id
    where a.caminho = p_nome and a.entidade = 'fatura' and f.status in ('recebida', 'aprovada', 'paga')) $$;

create or replace function public.fc_ti_pode_enviar(p_nome text) returns boolean language sql stable security definer set search_path = public as $$
  select public.fc_eh_fin() and exists (select 1 from gf_faturas f where f.id = public.fc_ti_fatura_do_caminho(p_nome)
    and f.status in ('aprovada', 'paga')) $$;

create or replace function public.fc_ti_pode_apagar(p_nome text) returns boolean language sql stable security definer set search_path = public as $$
  select public.fc_eh_fin() and not exists (select 1 from gf_anexos a where a.caminho = p_nome) $$;

drop policy if exists fc_ti_storage_ler on storage.objects;
drop policy if exists fc_ti_storage_enviar on storage.objects;
drop policy if exists fc_ti_storage_apagar on storage.objects;
create policy fc_ti_storage_ler on storage.objects for select to authenticated
  using (bucket_id = 'ti-fornecedores' and public.fc_ti_pode_ler(name));
create policy fc_ti_storage_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'ti-fornecedores' and public.fc_ti_pode_enviar(name));
create policy fc_ti_storage_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'ti-fornecedores' and owner_id = auth.uid()::text and public.fc_ti_pode_apagar(name));

create or replace function public.fc_ti_anexar(p_fatura bigint, p_caminho text, p_nome text, p_tamanho bigint, p_mime text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_quem text := public.fc_email();
begin
  if not public.fc_eh_fin() then raise exception 'Só o Financeiro anexa comprovantes de faturas de TI'; end if;
  if not exists (select 1 from gf_faturas where id = p_fatura and status in ('aprovada', 'paga')) then
    raise exception 'A fatura precisa estar aprovada pela TI'; end if;
  if public.fc_ti_fatura_do_caminho(p_caminho) is distinct from p_fatura then raise exception 'Caminho do anexo inválido'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'ti-fornecedores' and name = p_caminho and owner_id = auth.uid()::text) then
    raise exception 'Arquivo não encontrado. Envie de novo.'; end if;
  perform set_config('gf.quem', v_quem, true);
  insert into gf_anexos (entidade, entidade_id, tipo, nome, caminho, tamanho, mime, enviado_por)
  values ('fatura', p_fatura, 'comprovante', left(btrim(p_nome), 200), p_caminho, p_tamanho, coalesce(p_mime, ''), v_quem)
  returning id into v_id;
  return v_id;
end $$;

-- ---------- 4. endereço do Fornecedores nos e-mails ----------
update public.gf_config set valor = '"https://fornecedores.grupozerbini.com.br"' where chave = 'site_url';

-- ---------- permissões ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('fc_2fa_ok','gf_nome_compras','fc_ve_ti','fc_pode_ver','fc_ti_faturas','fc_ti_email_html',
             'fc_ti_linha','gf_fatura_financeiro','gf_auditar','fc_ti_pagar','fc_ti_fatura_do_caminho','fc_ti_pode_ler','fc_ti_pode_enviar',
             'fc_ti_pode_apagar','fc_ti_anexar') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('fc_2fa_ok','fc_ve_ti','fc_pode_ver','fc_ti_faturas','fc_ti_pagar','fc_ti_pode_ler','fc_ti_pode_enviar',
                     'fc_ti_pode_apagar','fc_ti_anexar','fc_ti_fatura_do_caminho') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

select 'ok: v1.3.0 aplicada (integração com Solicitações de Compra)' as resultado;
