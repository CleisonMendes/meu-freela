BEGIN;

CREATE TABLE public.establishments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100)
);
CREATE TABLE public.platform_creators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE public.establishments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_creators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_creators FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.platform_creators, public.establishments TO service_role;

INSERT INTO public.establishments(name) VALUES ('Meu estabelecimento');

CREATE FUNCTION public.is_creator() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_creators WHERE user_id = auth.uid());
$$;

ALTER TABLE public.app_users ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.app_users SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.app_users ALTER COLUMN establishment_id SET NOT NULL;

CREATE FUNCTION public.current_establishment() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN public.is_creator() THEN (
    SELECT id FROM public.establishments
    WHERE id::text = (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-establishment-id')
  ) ELSE (
    SELECT establishment_id FROM public.app_users WHERE user_id = auth.uid()
  ) END;
$$;

CREATE OR REPLACE FUNCTION public.my_access() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN public.is_creator() AND public.current_establishment() IS NOT NULL THEN 'creator'
    ELSE (SELECT access FROM public.app_users WHERE user_id = auth.uid()) END;
$$;

CREATE OR REPLACE FUNCTION public.is_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(public.my_access() IN ('creator','owner','manager'), false);
$$;

REVOKE ALL ON FUNCTION public.is_creator(), public.current_establishment() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_creator(), public.current_establishment() TO authenticated, service_role;
REVOKE ALL ON public.establishments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.establishments TO authenticated;
CREATE POLICY visible_establishments ON public.establishments FOR SELECT TO authenticated
USING (public.is_creator() OR id = public.current_establishment());
CREATE POLICY create_establishment ON public.establishments FOR INSERT TO authenticated
WITH CHECK (public.is_creator());

-- A Edge Function valida o estabelecimento e altera acessos usando a service role.
DROP POLICY IF EXISTS app_users_owner ON public.app_users;
DROP POLICY IF EXISTS app_users_read ON public.app_users;
REVOKE INSERT, UPDATE, DELETE ON public.app_users FROM PUBLIC, anon, authenticated;
CREATE POLICY own_app_user ON public.app_users FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Remove chaves externas antigas por data antes de tornar a data local ao estabelecimento.
DO $$
DECLARE relation record;
BEGIN
  FOR relation IN SELECT conrelid::regclass AS child, conname FROM pg_constraint
    WHERE confrelid = 'public.days'::regclass AND contype = 'f'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', relation.child, relation.conname);
  END LOOP;
END $$;

ALTER TABLE public.members ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.members SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.members ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX members_establishment_idx ON public.members(establishment_id);
CREATE POLICY tenant_scope ON public.members AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.days ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.days SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.days ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX days_establishment_idx ON public.days(establishment_id);
CREATE POLICY tenant_scope ON public.days AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.day_entries ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.day_entries SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.day_entries ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX day_entries_establishment_idx ON public.day_entries(establishment_id);
CREATE POLICY tenant_scope ON public.day_entries AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.bonus_adjustments ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.bonus_adjustments SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.bonus_adjustments ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX bonus_adjustments_establishment_idx ON public.bonus_adjustments(establishment_id);
CREATE POLICY tenant_scope ON public.bonus_adjustments AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.payments ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.payments SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.payments ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX payments_establishment_idx ON public.payments(establishment_id);
CREATE POLICY tenant_scope ON public.payments AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.goals ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.goals SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.goals ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX goals_establishment_idx ON public.goals(establishment_id);
CREATE POLICY tenant_scope ON public.goals AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.member_history ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.member_history SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.member_history ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX member_history_establishment_idx ON public.member_history(establishment_id);
CREATE POLICY tenant_scope ON public.member_history AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.audit_log ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.audit_log SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.audit_log ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX audit_log_establishment_idx ON public.audit_log(establishment_id);
CREATE POLICY tenant_scope ON public.audit_log AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.shift_templates ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.shift_templates SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.shift_templates ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX shift_templates_establishment_idx ON public.shift_templates(establishment_id);
CREATE POLICY tenant_scope ON public.shift_templates AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.member_availability ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.member_availability SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.member_availability ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX member_availability_establishment_idx ON public.member_availability(establishment_id);
CREATE POLICY tenant_scope ON public.member_availability AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.shift_assignments ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.shift_assignments SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.shift_assignments ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX shift_assignments_establishment_idx ON public.shift_assignments(establishment_id);
CREATE POLICY tenant_scope ON public.shift_assignments AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.shift_requirements ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.shift_requirements SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.shift_requirements ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX shift_requirements_establishment_idx ON public.shift_requirements(establishment_id);
CREATE POLICY tenant_scope ON public.shift_requirements AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.payment_plans ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.payment_plans SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.payment_plans ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX payment_plans_establishment_idx ON public.payment_plans(establishment_id);
CREATE POLICY tenant_scope ON public.payment_plans AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.payment_feedback ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.payment_feedback SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.payment_feedback ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX payment_feedback_establishment_idx ON public.payment_feedback(establishment_id);
CREATE POLICY tenant_scope ON public.payment_feedback AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.operation_events ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.operation_events SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.operation_events ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX operation_events_establishment_idx ON public.operation_events(establishment_id);
CREATE POLICY tenant_scope ON public.operation_events AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.app_notifications ADD COLUMN establishment_id uuid REFERENCES public.establishments(id);
UPDATE public.app_notifications SET establishment_id = (SELECT id FROM public.establishments);
ALTER TABLE public.app_notifications ALTER COLUMN establishment_id SET NOT NULL,
  ALTER COLUMN establishment_id SET DEFAULT public.current_establishment();
CREATE INDEX app_notifications_establishment_idx ON public.app_notifications(establishment_id);
CREATE POLICY tenant_scope ON public.app_notifications AS RESTRICTIVE FOR ALL TO authenticated
  USING (establishment_id = public.current_establishment())
  WITH CHECK (establishment_id = public.current_establishment());

ALTER TABLE public.days DROP CONSTRAINT days_pkey, ADD PRIMARY KEY (establishment_id, date);
ALTER TABLE public.goals DROP CONSTRAINT goals_pkey, ADD PRIMARY KEY (establishment_id, month_key);
ALTER TABLE public.shift_requirements DROP CONSTRAINT shift_requirements_work_date_role_key,
  ADD UNIQUE (establishment_id, work_date, role);

ALTER TABLE public.day_entries ADD FOREIGN KEY (establishment_id, day_date) REFERENCES public.days(establishment_id, date) ON DELETE RESTRICT;
ALTER TABLE public.bonus_adjustments ADD FOREIGN KEY (establishment_id, day_date) REFERENCES public.days(establishment_id, date) ON DELETE RESTRICT;
ALTER TABLE public.payments ADD FOREIGN KEY (establishment_id, day_date) REFERENCES public.days(establishment_id, date) ON DELETE RESTRICT;
ALTER TABLE public.members ADD UNIQUE (establishment_id, id);
ALTER TABLE public.shift_templates ADD UNIQUE (establishment_id, id);
ALTER TABLE public.payments ADD UNIQUE (establishment_id, id);
ALTER TABLE public.payment_plans ADD UNIQUE (establishment_id, id);
ALTER TABLE public.app_users ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.day_entries ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.bonus_adjustments ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.payments ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.member_availability ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.shift_assignments ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.payment_plans ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.payment_feedback ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.operation_events ADD FOREIGN KEY (establishment_id, member_id) REFERENCES public.members(establishment_id, id);
ALTER TABLE public.shift_assignments ADD FOREIGN KEY (establishment_id, template_id) REFERENCES public.shift_templates(establishment_id, id);
ALTER TABLE public.payment_feedback ADD FOREIGN KEY (establishment_id, payment_id) REFERENCES public.payments(establishment_id, id);
ALTER TABLE public.payment_feedback ADD FOREIGN KEY (establishment_id, plan_id) REFERENCES public.payment_plans(establishment_id, id);

CREATE TABLE public.establishment_roles (
  establishment_id uuid NOT NULL DEFAULT public.current_establishment() REFERENCES public.establishments(id),
  name text NOT NULL CHECK (name = trim(name) AND length(name) BETWEEN 1 AND 60),
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (establishment_id, name)
);
CREATE UNIQUE INDEX establishment_role_name_ci ON public.establishment_roles (establishment_id, lower(name));
INSERT INTO public.establishment_roles (establishment_id, name)
  SELECT id, unnest(ARRAY['Garçom','Caixa','Bar','Cozinha','Cozinheira','Bartender','Portaria','Cumim'])
  FROM public.establishments;
ALTER TABLE public.establishment_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.establishment_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE (active) ON public.establishment_roles TO authenticated;
CREATE POLICY read_roles ON public.establishment_roles FOR SELECT TO authenticated
USING (establishment_id = public.current_establishment());
CREATE POLICY add_roles ON public.establishment_roles FOR INSERT TO authenticated
WITH CHECK (establishment_id = public.current_establishment() AND public.my_access() IN ('creator','owner'));
CREATE POLICY edit_roles ON public.establishment_roles FOR UPDATE TO authenticated
USING (establishment_id = public.current_establishment() AND public.my_access() IN ('creator','owner'))
WITH CHECK (establishment_id = public.current_establishment() AND public.my_access() IN ('creator','owner'));

ALTER TABLE public.members DROP CONSTRAINT members_role_check,
  ADD FOREIGN KEY (establishment_id, role) REFERENCES public.establishment_roles(establishment_id, name);
ALTER TABLE public.shift_requirements DROP CONSTRAINT shift_requirements_role_check,
  ADD FOREIGN KEY (establishment_id, role) REFERENCES public.establishment_roles(establishment_id, name);

CREATE FUNCTION public.validate_active_job_role() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.role = OLD.role AND NEW.establishment_id = OLD.establishment_id THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'members' AND TG_OP = 'INSERT' AND EXISTS (
    SELECT 1 FROM public.members WHERE id = NEW.id AND establishment_id = NEW.establishment_id AND role = NEW.role
  ) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.establishment_roles
    WHERE establishment_id = NEW.establishment_id AND name = NEW.role AND active)
  THEN RAISE EXCEPTION 'Escolha uma função ativa deste estabelecimento.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER validate_member_job_role BEFORE INSERT OR UPDATE OF role ON public.members
FOR EACH ROW EXECUTE FUNCTION public.validate_active_job_role();
CREATE TRIGGER validate_requirement_job_role BEFORE INSERT OR UPDATE OF role ON public.shift_requirements
FOR EACH ROW EXECUTE FUNCTION public.validate_active_job_role();
REVOKE ALL ON FUNCTION public.validate_active_job_role() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.seed_establishment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.establishment_roles(establishment_id, name)
  SELECT NEW.id, unnest(ARRAY['Garçom','Caixa','Cozinheira','Bartender','Portaria','Cumim']);
  INSERT INTO public.goals(establishment_id, month_key, amount_cents)
  VALUES (NEW.id, 'default', 400000);
  RETURN NEW;
END $$;
CREATE TRIGGER seed_establishment AFTER INSERT ON public.establishments
FOR EACH ROW EXECUTE FUNCTION public.seed_establishment();

CREATE OR REPLACE FUNCTION public.ensure_day(d date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE tenant uuid := public.current_establishment();
BEGIN
  IF tenant IS NULL OR public.my_access() IS NULL THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  INSERT INTO public.days(establishment_id, date) VALUES (tenant, d)
  ON CONFLICT (establishment_id, date) DO NOTHING;
END $$;

create or replace function public.tg_members_biu() returns trigger language plpgsql as $$
begin
  new.name := trim(new.name);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if old.active and not new.active then new.deactivated_at := now(); end if;
    if not old.active and new.active then new.deactivated_at := null; end if;
  end if;
  return new;
end $$;
DROP TRIGGER IF EXISTS app_users_guard ON public.app_users;
DROP FUNCTION IF EXISTS public.tg_app_users_guard();

create or replace function public.tg_entries_guard() returns trigger language plpgsql as $$
declare st text; r text; d date := coalesce(new.day_date, old.day_date);
begin
  select status into st from public.days where date = d and establishment_id = case when tg_op = 'DELETE' then old.establishment_id else new.establishment_id end;
  if st is distinct from 'open' then
    raise exception 'O dia % está fechado: não é possível alterar lançamentos.', d;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.sales_cents > 0 then
    select role into r from public.members where id = new.member_id;
    if r is distinct from 'Garçom' then
      raise exception 'Só garçons têm vendas lançadas.';
    end if;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
create or replace function public.tg_bonus_guard() returns trigger language plpgsql as $$
declare st text; d date := coalesce(new.day_date, old.day_date);
begin
  select status into st from public.days where date = d and establishment_id = case when tg_op = 'DELETE' then old.establishment_id else new.establishment_id end;
  if st is distinct from 'open' then
    raise exception 'O dia % está fechado: não é possível ajustar o bônus.', d;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.created_by := auth.uid();
  return new;
end $$;
create or replace function public.tg_payments_guard() returns trigger language plpgsql as $$
declare st text;
begin
  if tg_op = 'INSERT' then
    select status into st from public.days where date = new.day_date and establishment_id = new.establishment_id;
    if st is distinct from 'closed' then
      raise exception 'Só é possível registrar pagamento de um dia fechado.';
    end if;
    new.created_by := auth.uid();
    return new;
  end if;
  -- UPDATE: só o estorno é permitido
  if old.voided_at is not null then raise exception 'Este pagamento já foi estornado.'; end if;
  if (to_jsonb(new) - 'voided_at' - 'voided_by' - 'void_reason')
     is distinct from (to_jsonb(old) - 'voided_at' - 'voided_by' - 'void_reason') then
    raise exception 'Pagamentos não podem ser editados: estorne e registre de novo.';
  end if;
  if new.void_reason is null or length(trim(new.void_reason)) = 0 then
    raise exception 'Informe o motivo do estorno.';
  end if;
  new.voided_at := now(); new.voided_by := auth.uid();
  return new;
end $$;
CREATE OR REPLACE FUNCTION public.log_workflow_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid := auth.uid(); v_member uuid; v_id uuid; v_action text; v_details jsonb := '{}'::jsonb;
BEGIN
 IF TG_OP = 'DELETE' THEN
   v_id := OLD.id;
 ELSE
   v_id := NEW.id;
 END IF;
 v_member := CASE WHEN TG_OP = 'DELETE' THEN OLD.member_id ELSE NEW.member_id END;
 v_action := CASE WHEN TG_OP='INSERT' THEN 'created' WHEN TG_OP='DELETE' THEN 'deleted' ELSE 'updated' END;
 IF TG_TABLE_NAME = 'payments' THEN
   v_details := jsonb_build_object('amount_before',CASE WHEN TG_OP='INSERT' THEN null ELSE OLD.amount_cents END,
     'amount_after',CASE WHEN TG_OP='DELETE' THEN null ELSE NEW.amount_cents END,
     'void_before',CASE WHEN TG_OP='INSERT' THEN null ELSE OLD.voided_at END,
     'void_after',CASE WHEN TG_OP='DELETE' THEN null ELSE NEW.voided_at END);
 ELSIF TG_TABLE_NAME = 'payment_plans' THEN
   v_details := jsonb_build_object('due_before',CASE WHEN TG_OP='INSERT' THEN null ELSE OLD.due_date END,
     'due_after',CASE WHEN TG_OP='DELETE' THEN null ELSE NEW.due_date END,
     'amount_before',CASE WHEN TG_OP='INSERT' THEN null ELSE OLD.expected_amount_cents END,
     'amount_after',CASE WHEN TG_OP='DELETE' THEN null ELSE NEW.expected_amount_cents END);
 ELSIF TG_TABLE_NAME = 'payment_feedback' THEN
   v_details := jsonb_build_object('response', CASE WHEN TG_OP='DELETE' THEN OLD.response ELSE NEW.response END,
     'review_status', CASE WHEN TG_OP='DELETE' THEN OLD.review_status ELSE NEW.review_status END);
 ELSIF TG_TABLE_NAME = 'shift_assignments' THEN
   v_details := jsonb_build_object('date',CASE WHEN TG_OP='DELETE' THEN OLD.work_date ELSE NEW.work_date END,
     'status',CASE WHEN TG_OP='DELETE' THEN OLD.status ELSE NEW.status END,
     'reply_status',CASE WHEN TG_OP='DELETE' THEN OLD.reply_status ELSE NEW.reply_status END);
 END IF;
 INSERT INTO public.operation_events(establishment_id,actor,member_id,entity,entity_id,action,details)
 VALUES(CASE WHEN TG_OP = 'DELETE' THEN OLD.establishment_id ELSE NEW.establishment_id END,v_actor,v_member,TG_TABLE_NAME,v_id,v_action,v_details);
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE OR REPLACE FUNCTION public.notify_workflow_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_recipient uuid; v_title text; v_body text; v_cat text;
BEGIN
 IF TG_TABLE_NAME = 'shift_assignments' THEN
   IF TG_OP='UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status
      AND OLD.start_time IS NOT DISTINCT FROM NEW.start_time
      AND OLD.end_time IS NOT DISTINCT FROM NEW.end_time
      AND OLD.work_date IS NOT DISTINCT FROM NEW.work_date THEN RETURN NEW; END IF;
   v_title := CASE WHEN NEW.status='cancelled' THEN 'Escala cancelada' ELSE 'Escala atualizada' END;
   v_body := 'Confira sua escala de ' || NEW.work_date::text;
   v_cat := 'schedule';
 ELSIF TG_TABLE_NAME='payment_plans' THEN
   v_title := 'Previsão de pagamento'; v_body := 'Confira a previsão para ' || NEW.work_date::text; v_cat := 'payment';
 ELSIF TG_TABLE_NAME='payments' THEN
   IF NEW.voided_at IS NOT NULL THEN v_title := 'Pagamento estornado';
   ELSE v_title := 'Pagamento registrado'; END IF;
   v_body := 'Confira o pagamento do serviço de ' || NEW.day_date::text; v_cat := 'payment';
 ELSE RETURN NEW; END IF;
 FOR v_recipient IN SELECT user_id FROM public.app_users WHERE establishment_id=NEW.establishment_id AND member_id=NEW.member_id AND access='member'
 LOOP
  INSERT INTO public.app_notifications(establishment_id,recipient_id,title,body,category) VALUES(NEW.establishment_id,v_recipient,v_title,v_body,v_cat);
 END LOOP;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.notify_payment_feedback() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user uuid;
BEGIN
 IF TG_OP = 'INSERT' OR NEW.response IS DISTINCT FROM OLD.response OR NEW.review_status IS DISTINCT FROM OLD.review_status THEN
  IF NEW.review_status = 'pending' THEN
   FOR v_user IN SELECT user_id FROM public.app_users WHERE establishment_id=NEW.establishment_id AND access IN ('owner','manager') LOOP
    INSERT INTO public.app_notifications(establishment_id,recipient_id,title,body,category)
    VALUES(NEW.establishment_id,v_user,CASE WHEN NEW.response='dispute' THEN 'Contestação financeira' ELSE 'Recebimento confirmado' END,
      'Há uma nova resposta para analisar em Pagamentos.', 'payment');
   END LOOP;
  ELSE
   FOR v_user IN SELECT user_id FROM public.app_users WHERE establishment_id=NEW.establishment_id AND member_id=NEW.member_id AND access='member' LOOP
    INSERT INTO public.app_notifications(establishment_id,recipient_id,title,body,category)
    VALUES(NEW.establishment_id,v_user,'Contestação analisada','Confira sua solicitação de correção.', 'payment');
   END LOOP;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.copy_schedule_week(p_source_monday date, p_destination_monday date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_count integer := 0; v_row record; v_day date;
BEGIN
 IF NOT public.is_staff() THEN RAISE EXCEPTION 'Somente gestão pode copiar escalas.'; END IF;
 IF p_source_monday IS NULL OR p_destination_monday IS NULL OR p_source_monday=p_destination_monday THEN
   RAISE EXCEPTION 'Selecione duas semanas diferentes.';
 END IF;
 IF EXTRACT(ISODOW FROM p_source_monday) <> 1 OR EXTRACT(ISODOW FROM p_destination_monday) <> 1 THEN
   RAISE EXCEPTION 'As datas devem corresponder a segundas-feiras.';
 END IF;
 FOR v_row IN SELECT * FROM public.shift_assignments WHERE establishment_id = public.current_establishment() AND status='confirmed'
   AND work_date BETWEEN p_source_monday AND p_source_monday + 6 ORDER BY work_date,start_time LOOP
  v_day := p_destination_monday + (v_row.work_date - p_source_monday);
  IF NOT EXISTS (SELECT 1 FROM public.shift_assignments WHERE member_id=v_row.member_id AND work_date=v_day
     AND start_time=v_row.start_time AND end_time=v_row.end_time AND status='confirmed') THEN
    INSERT INTO public.shift_assignments(member_id,work_date,start_time,end_time,template_id,notes,created_by)
    VALUES(v_row.member_id,v_day,v_row.start_time,v_row.end_time,v_row.template_id,v_row.notes,auth.uid());
    v_count := v_count + 1;
  END IF;
 END LOOP;
 RETURN v_count;
END $$;
CREATE OR REPLACE FUNCTION public.cancel_schedule_day(p_day date, p_reason text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_count integer;
BEGIN
 IF NOT public.is_staff() THEN RAISE EXCEPTION 'Somente gestão pode cancelar escalas.'; END IF;
 IF length(trim(coalesce(p_reason,''))) < 5 THEN RAISE EXCEPTION 'Informe motivo com pelo menos 5 caracteres.'; END IF;
 UPDATE public.shift_assignments SET status='cancelled',notes=left(trim(p_reason),300)
 WHERE establishment_id = public.current_establishment() AND work_date=p_day AND status='confirmed';
 GET DIAGNOSTICS v_count = ROW_COUNT;
 RETURN v_count;
END $$;
CREATE OR REPLACE FUNCTION public.reschedule_shifts(p_ids uuid[], p_start time, p_end time, p_reason text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_count integer;
BEGIN
 IF NOT public.is_staff() THEN RAISE EXCEPTION 'Somente gestão pode editar escalas.'; END IF;
 IF p_ids IS NULL OR cardinality(p_ids)=0 OR cardinality(p_ids)>50 THEN RAISE EXCEPTION 'Selecione de 1 a 50 turnos.'; END IF;
 IF p_start IS NULL OR p_end IS NULL OR p_start=p_end THEN RAISE EXCEPTION 'Horários inválidos.'; END IF;
 IF length(trim(coalesce(p_reason,''))) < 5 THEN RAISE EXCEPTION 'Informe uma justificativa de pelo menos 5 caracteres.'; END IF;
 UPDATE public.shift_assignments
 SET start_time=p_start,end_time=p_end,notes=left(trim(p_reason),300),reply_status='pending',reply_note=NULL,replied_at=NULL
 WHERE establishment_id = public.current_establishment() AND id=ANY(p_ids) AND status='confirmed';
 GET DIAGNOSTICS v_count=ROW_COUNT;
 IF v_count <> (SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN
   RAISE EXCEPTION 'Uma ou mais escalas não existem ou foram canceladas.';
 END IF;
 RETURN v_count;
END $$;

-- Escopo validado no servidor. Uma falha reverte toda a limpeza.
CREATE FUNCTION public.reset_establishment(p_establishment uuid, p_confirmation text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_creator() OR p_establishment IS NULL
    OR p_establishment IS DISTINCT FROM public.current_establishment()
    OR p_confirmation IS DISTINCT FROM 'LIMPAR DADOS'
  THEN RAISE EXCEPTION 'Limpeza não autorizada.' USING ERRCODE = '42501'; END IF;

  LOCK TABLE public.app_users, public.days, public.day_entries, public.bonus_adjustments,
    public.payment_feedback, public.payment_plans, public.payments, public.shift_assignments,
    public.shift_requirements, public.member_availability, public.shift_templates, public.members,
    public.goals, public.member_history, public.operation_events, public.app_notifications, public.audit_log
    IN SHARE ROW EXCLUSIVE MODE;

  DELETE FROM public.app_users WHERE establishment_id = p_establishment AND access <> 'owner';
  UPDATE public.app_users SET member_id = NULL WHERE establishment_id = p_establishment AND member_id IS NOT NULL;
  UPDATE public.days SET status = 'open', closing = NULL WHERE establishment_id = p_establishment AND status = 'closed';
  DELETE FROM public.payment_feedback WHERE establishment_id = p_establishment;
  DELETE FROM public.payment_plans WHERE establishment_id = p_establishment;
  DELETE FROM public.payments WHERE establishment_id = p_establishment;
  DELETE FROM public.bonus_adjustments WHERE establishment_id = p_establishment;
  DELETE FROM public.day_entries WHERE establishment_id = p_establishment;
  DELETE FROM public.days WHERE establishment_id = p_establishment;
  DELETE FROM public.shift_assignments WHERE establishment_id = p_establishment;
  DELETE FROM public.shift_requirements WHERE establishment_id = p_establishment;
  DELETE FROM public.member_availability WHERE establishment_id = p_establishment;
  DELETE FROM public.shift_templates WHERE establishment_id = p_establishment;
  DELETE FROM public.operation_events WHERE establishment_id = p_establishment;
  DELETE FROM public.members WHERE establishment_id = p_establishment;
  DELETE FROM public.member_history WHERE establishment_id = p_establishment;
  DELETE FROM public.app_notifications WHERE establishment_id = p_establishment;
  DELETE FROM public.audit_log WHERE establishment_id = p_establishment;
  DELETE FROM public.goals WHERE establishment_id = p_establishment;
  INSERT INTO public.goals(establishment_id, month_key, amount_cents)
  VALUES (p_establishment, 'default', 400000);
  INSERT INTO public.audit_log(establishment_id, actor, action, entity, entity_key)
  VALUES (p_establishment, auth.uid(), 'data_reset', 'establishment', p_establishment::text);
  INSERT INTO public.operation_events(establishment_id, actor, entity, entity_id, action)
  VALUES (p_establishment, auth.uid(), 'establishments', p_establishment, 'data_reset');
END $$;
REVOKE ALL ON FUNCTION public.reset_establishment(uuid,text), public.seed_establishment() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_establishment(uuid,text) TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
