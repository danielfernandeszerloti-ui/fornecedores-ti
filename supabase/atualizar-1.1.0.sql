-- =====================================================================
-- Fornecedores e Despesas de TI — atualização para a v1.1.0 (compras parceladas)
-- Rode UMA vez no SQL Editor do projeto do Compras. Não apaga nada.
-- - faturas ganham parcela, total de parcelas e um código que liga as parcelas da mesma compra
-- - a regra de duplicidade deixa de marcar parcelas diferentes com a mesma NF
-- =====================================================================
alter table public.gf_faturas add column if not exists parcela int;
alter table public.gf_faturas add column if not exists parcelas int;
alter table public.gf_faturas add column if not exists grupo_parcelas uuid;
do $$ begin
  alter table public.gf_faturas add constraint gf_faturas_parcela_ck
    check ((parcela is null and parcelas is null) or (parcela between 1 and parcelas and parcelas between 2 and 120));
exception when duplicate_object then null; end $$;
create index if not exists gf_faturas_grupo on public.gf_faturas (grupo_parcelas) where grupo_parcelas is not null;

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

select 'ok: v1.1.0 aplicada' as resultado;
