-- ============================================================
--  JUICIOS estilo Ace Attorney con chat en vivo. Escritura SOLO por RPC (security definer); lectura para authenticated.
--  Ejecutar en Supabase -> SQL Editor. Re-ejecutable (no borra datos). Requiere admin.sql (is_admin) y la tabla players.
--
--  MECANICA
--  * Flujo: proposed -> (2 votos a favor de jugadores != creador (el admin vota como jugador si lo es) | trial_admin_force) approved
--           o rejected (2 en contra). approved -> open (creador o admin; solo UN juicio open a la vez) -> closed.
--  * Roles (solo con juicio open): juez, fiscal, defensa (uno de cada por juicio), testigo y publico (ilimitados).
--    Una persona un rol; un personaje (clave de CHARACTERS) solo lo puede tener una persona por juicio.
--    No se puede soltar el rol con penalizaciones > 0 (evita borrar penalizaciones).
--  * Chat: todos los que tienen rol. 'objection' solo fiscal/defensa, max 3 por persona y juicio. 'holdit' cualquier rol salvo publico.
--    'takethat' y 'evidence' (presentar prueba) fiscal/defensa/juez/testigo y exigen evidence_id de ese juicio. 1 mensaje/segundo por usuario.
--  * Penalizaciones: fiscal/defensa tienen penalties 0..5 (trial_roles.penalties). El JUEZ (o admin) resuelve cada objecion con
--    trial_rule_objection: rechazada (sustained=false) => +1 penalizacion al que objeto y judge_trust -1; a 5 penalizaciones queda
--    SILENCIADO (no puede enviar mensajes hasta el fin). Aceptada => solo mensaje de sistema.
--    judge_trust (0..5) es la barra comun del juez: si llega a 0 el juicio se cierra solo como 'nulo' (juicio nulo).
--  * Cierre: juez del caso o admin, veredicto culpable|inocente|nulo + texto <= 300. Sin juez asignado tambien puede cerrar el CREADOR.
--    Anti-bloqueo: trial_close_stale(trial): cualquier jugador con rol cierra como 'nulo' un juicio open pasadas 6 h desde opened_at.
-- ============================================================

create table if not exists public.trials (
  id            bigint generated always as identity primary key,
  creator_id    uuid not null references public.profiles(id) on delete cascade,
  title         text not null check (char_length(title) between 3 and 80),
  case_text     text not null default '' check (char_length(case_text) <= 800),
  defendant     text not null check (char_length(defendant) between 1 and 60),
  charge        text not null default '' check (char_length(charge) <= 120),
  status        text not null default 'proposed' check (status in ('proposed','approved','rejected','open','closed')),
  verdict       text check (verdict in ('culpable','inocente','nulo')),
  verdict_text  text not null default '' check (char_length(verdict_text) <= 300),
  judge_trust   int  not null default 5 check (judge_trust between 0 and 5),
  created_at    timestamptz not null default now(),
  opened_at     timestamptz,
  closed_at     timestamptz
);
create unique index if not exists trials_one_open on public.trials ((true)) where status = 'open';   -- solo un juicio abierto
create index if not exists trials_creator_idx on public.trials (creator_id, status);

create table if not exists public.trial_votes (
  trial_id   bigint not null references public.trials(id) on delete cascade,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  approve    boolean not null,
  created_at timestamptz not null default now(),
  primary key (trial_id, user_id)
);

create table if not exists public.trial_roles (
  trial_id  bigint not null references public.trials(id) on delete cascade,
  user_id   uuid   not null references public.profiles(id) on delete cascade,
  role      text   not null check (role in ('juez','fiscal','defensa','testigo','publico')),
  character text   not null,
  penalties int    not null default 0 check (penalties between 0 and 5),
  primary key (trial_id, user_id),
  unique (trial_id, character)
);
create unique index if not exists trial_roles_unique_role on public.trial_roles (trial_id, role) where role in ('juez','fiscal','defensa');

create table if not exists public.trial_evidence (
  id         bigint generated always as identity primary key,
  trial_id   bigint not null references public.trials(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 60),
  descr      text not null default '' check (char_length(descr) <= 300),
  added_by   uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists trial_evidence_trial_idx on public.trial_evidence (trial_id);

create table if not exists public.trial_messages (
  id          bigint generated always as identity primary key,
  trial_id    bigint not null references public.trials(id) on delete cascade,
  user_id     uuid   not null references public.profiles(id) on delete cascade,
  kind        text   not null check (kind in ('chat','objection','holdit','takethat','evidence','system')),
  body        text   not null check (char_length(body) between 1 and 280),
  evidence_id bigint references public.trial_evidence(id) on delete set null,
  ruling      text check (ruling in ('sustained','overruled')),   -- solo objeciones, lo fija el juez
  created_at  timestamptz not null default now()
);
create index if not exists trial_messages_trial_idx on public.trial_messages (trial_id, id);
create index if not exists trial_messages_user_idx  on public.trial_messages (user_id, created_at desc);

alter table public.trials         enable row level security;
alter table public.trial_votes    enable row level security;
alter table public.trial_roles    enable row level security;
alter table public.trial_evidence enable row level security;
alter table public.trial_messages enable row level security;
drop policy if exists trials_read         on public.trials;
drop policy if exists trial_votes_read    on public.trial_votes;
drop policy if exists trial_roles_read    on public.trial_roles;
drop policy if exists trial_evidence_read on public.trial_evidence;
drop policy if exists trial_messages_read on public.trial_messages;
create policy trials_read         on public.trials         for select to authenticated using (true);
create policy trial_votes_read    on public.trial_votes    for select to authenticated using (true);
create policy trial_roles_read    on public.trial_roles    for select to authenticated using (true);
create policy trial_evidence_read on public.trial_evidence for select to authenticated using (true);
create policy trial_messages_read on public.trial_messages for select to authenticated using (true);
revoke all on public.trials, public.trial_votes, public.trial_roles, public.trial_evidence, public.trial_messages from anon, authenticated;
grant select on public.trials, public.trial_votes, public.trial_roles, public.trial_evidence, public.trial_messages to authenticated;

-- ---------- helpers internos ----------
-- lista cerrada de personajes (debe coincidir con CHARACTERS de js/api.js)
create or replace function public._trial_characters() returns text[] language sql immutable as $$
  select array['phoenix','maya','edgeworth','mia','franziska','larry','godot','judge','pearl','gumshoe',
               'athena','apollo','trucy','klavier','vonkarma','ema','kay','iris','winston','lotta']
$$;
revoke all on function public._trial_characters() from public, anon, authenticated;

create or replace function public._trial_sys(p_trial bigint, p_uid uuid, p_body text, p_evidence bigint default null)
returns void language sql security definer set search_path = public as $$
  insert into trial_messages(trial_id, user_id, kind, body, evidence_id) values (p_trial, p_uid, case when p_evidence is null then 'system' else 'evidence' end, left(p_body, 280), p_evidence)
$$;
revoke all on function public._trial_sys(bigint, uuid, text, bigint) from public, anon, authenticated;

-- nombre para mensajes de sistema: «nombre» sin saltos de linea, max 30
create or replace function public._trial_name(p_uid uuid) returns text language sql security definer set search_path = public as $$
  select '«' || left(btrim(regexp_replace(coalesce((select display_name from profiles where id = p_uid), '?'), E'[\r\n]+', ' ', 'g')), 30) || '»'
$$;
revoke all on function public._trial_name(uuid) from public, anon, authenticated;

-- jugador o admin
create or replace function public._trial_actor() returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null or not (public.is_admin() or exists (select 1 from players where user_id = uid)) then raise exception 'solo los jugadores pueden participar en juicios'; end if;
  return uid;
end $$;
revoke all on function public._trial_actor() from public, anon, authenticated;

-- ---------- proponer ----------
create or replace function public.trial_propose(p_title text, p_case text, p_defendant text, p_charge text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._trial_actor();
  t text := btrim(coalesce(p_title, '')); c text := btrim(coalesce(p_case, ''));
  d text := btrim(coalesce(p_defendant, '')); ch text := btrim(coalesce(p_charge, ''));
  nid bigint;
begin
  if char_length(t) not between 3 and 80 or char_length(c) > 800 or char_length(d) not between 1 and 60 or char_length(ch) > 120 then raise exception 'datos no validos'; end if;
  perform pg_advisory_xact_lock(hashtext('trial_propose:' || uid::text));
  if not public.is_admin() then
    if exists (select 1 from trials where creator_id = uid and status = 'proposed') then raise exception 'ya tienes una propuesta pendiente'; end if;
    if (select count(*) from trials where creator_id = uid and status in ('proposed','approved')) >= 3 then raise exception 'maximo de juicios pendientes'; end if;
  end if;
  insert into trials(creator_id, title, case_text, defendant, charge) values (uid, t, c, d, ch) returning id into nid;
  return jsonb_build_object('id', nid);
end $$;

-- ---------- votar ----------
create or replace function public.trial_vote(p_trial bigint, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype; yes int; no int; st text;
begin
  if p_approve is null then raise exception 'datos no validos'; end if;
  select * into tr from trials where id = p_trial for update;
  if not found or tr.status <> 'proposed' then raise exception 'juicio no disponible'; end if;
  if tr.creator_id = uid then raise exception 'juicio propio'; end if;
  if exists (select 1 from trial_votes where trial_id = p_trial and user_id = uid) then raise exception 'ya has votado'; end if;
  insert into trial_votes(trial_id, user_id, approve) values (p_trial, uid, p_approve);
  select count(*) filter (where approve), count(*) filter (where not approve) into yes, no from trial_votes where trial_id = p_trial;
  st := case when yes >= 2 then 'approved' when no >= 2 then 'rejected' else 'proposed' end;
  if st <> 'proposed' then update trials set status = st where id = p_trial; end if;
  return jsonb_build_object('status', st);
end $$;

create or replace function public.trial_admin_force(p_trial bigint, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare tr trials%rowtype;
begin
  if not public.is_admin() then raise exception 'solo el admin'; end if;
  if p_status not in ('approved','rejected') then raise exception 'datos no validos'; end if;
  select * into tr from trials where id = p_trial for update;
  if not found or tr.status not in ('proposed','approved') then raise exception 'juicio no disponible'; end if;
  update trials set status = p_status where id = p_trial;
  return jsonb_build_object('status', p_status);
end $$;

-- ---------- abrir ----------
create or replace function public.trial_open(p_trial bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype;
begin
  select * into tr from trials where id = p_trial for update;
  if not found then raise exception 'juicio no disponible'; end if;
  if tr.creator_id <> uid and not public.is_admin() then raise exception 'juicio ajeno'; end if;
  if tr.status <> 'approved' then raise exception 'juicio no aprobado'; end if;
  if exists (select 1 from trials where status = 'open') then raise exception 'ya hay un juicio abierto'; end if;
  begin
    update trials set status = 'open', opened_at = now() where id = p_trial;
  exception when unique_violation then raise exception 'ya hay un juicio abierto'; end;
  perform _trial_sys(p_trial, uid, 'Se abre el juicio: ' || tr.title);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- roles ----------
create or replace function public.trial_claim_role(p_trial bigint, p_role text, p_character text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype; c text := lower(btrim(coalesce(p_character, '')));
begin
  if p_role not in ('juez','fiscal','defensa','testigo','publico') or not (c = any (public._trial_characters())) then raise exception 'datos no validos'; end if;
  select * into tr from trials where id = p_trial for update;
  if not found or tr.status <> 'open' then raise exception 'juicio no abierto'; end if;
  if exists (select 1 from trial_roles where trial_id = p_trial and user_id = uid) then raise exception 'ya tienes rol'; end if;
  if exists (select 1 from trial_roles where trial_id = p_trial and character = c) then raise exception 'personaje ocupado'; end if;
  if p_role in ('juez','fiscal','defensa') and exists (select 1 from trial_roles where trial_id = p_trial and role = p_role) then raise exception 'rol ocupado'; end if;
  begin
    insert into trial_roles(trial_id, user_id, role, character) values (p_trial, uid, p_role, c);
  exception when unique_violation then raise exception 'rol ocupado'; end;
  perform _trial_sys(p_trial, uid, public._trial_name(uid) || ' entra como ' || p_role || ' (' || c || ')');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.trial_release_role(p_trial bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); r trial_roles%rowtype;
begin
  perform 1 from trials where id = p_trial for update;   -- serializa con trial_rule_objection
  select * into r from trial_roles where trial_id = p_trial and user_id = uid for update;
  if not found then raise exception 'sin rol'; end if;
  if r.penalties > 0 then raise exception 'con penalizaciones no puedes salir'; end if;
  delete from trial_roles where trial_id = p_trial and user_id = uid;
  perform _trial_sys(p_trial, uid, public._trial_name(uid) || ' deja el rol de ' || r.role);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- mensajes ----------
create or replace function public.trial_say(p_trial bigint, p_kind text, p_body text, p_evidence bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype; r trial_roles%rowtype; b text := btrim(coalesce(p_body, '')); mid bigint;
begin
  if p_kind not in ('chat','objection','holdit','takethat','evidence') or char_length(b) not between 1 and 280 then raise exception 'datos no validos'; end if;
  select * into tr from trials where id = p_trial for update;   -- serializa con trial_rule_objection
  if not found or tr.status <> 'open' then raise exception 'juicio no abierto'; end if;
  select * into r from trial_roles where trial_id = p_trial and user_id = uid;
  if not found then raise exception 'sin rol'; end if;
  if r.penalties >= 5 then raise exception 'silenciado'; end if;
  perform pg_advisory_xact_lock(hashtext('trial_say:' || uid::text));
  if exists (select 1 from trial_messages where user_id = uid and kind <> 'system' and created_at > clock_timestamp() - interval '1 second') then raise exception 'demasiado rapido'; end if;
  if p_kind = 'objection' then
    if r.role not in ('fiscal','defensa') then raise exception 'rol no permitido'; end if;
    if (select count(*) from trial_messages where trial_id = p_trial and user_id = uid and kind = 'objection') >= 3 then raise exception 'maximo de objeciones'; end if;
  elsif p_kind = 'holdit' then
    if r.role = 'publico' then raise exception 'rol no permitido'; end if;
  elsif p_kind in ('takethat','evidence') then
    if r.role not in ('fiscal','defensa','juez','testigo') then raise exception 'rol no permitido'; end if;
    if p_evidence is null or not exists (select 1 from trial_evidence where id = p_evidence and trial_id = p_trial) then raise exception 'prueba no valida'; end if;
  end if;
  if p_kind not in ('takethat','evidence') then p_evidence := null; end if;
  insert into trial_messages(trial_id, user_id, kind, body, evidence_id) values (p_trial, uid, p_kind, b, p_evidence) returning id into mid;
  return jsonb_build_object('id', mid);
end $$;

-- cierre comun (veredicto)
create or replace function public._trial_finish(p_trial bigint, p_uid uuid, p_verdict text, p_text text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update trials set status = 'closed', verdict = p_verdict, verdict_text = p_text, closed_at = now() where id = p_trial;
  perform _trial_sys(p_trial, p_uid, 'VEREDICTO: ' || upper(p_verdict) || case when p_text <> '' then ' - ' || p_text else '' end);
end $$;
revoke all on function public._trial_finish(bigint, uuid, text, text) from public, anon, authenticated;

create or replace function public.trial_rule_objection(p_trial bigint, p_message bigint, p_sustained boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype; m trial_messages%rowtype; pen int; trust int;
begin
  if p_sustained is null then raise exception 'datos no validos'; end if;
  select * into tr from trials where id = p_trial for update;
  if not found or tr.status <> 'open' then raise exception 'juicio no abierto'; end if;
  if not public.is_admin() and not exists (select 1 from trial_roles where trial_id = p_trial and user_id = uid and role = 'juez') then raise exception 'solo el juez'; end if;
  select * into m from trial_messages where id = p_message and trial_id = p_trial and kind = 'objection' for update;
  if not found then raise exception 'objecion no valida'; end if;
  if m.ruling is not null then raise exception 'objecion ya resuelta'; end if;
  update trial_messages set ruling = case when p_sustained then 'sustained' else 'overruled' end where id = p_message;
  if p_sustained then
    perform _trial_sys(p_trial, uid, 'Objecion aceptada');
  else
    update trial_roles set penalties = least(5, penalties + 1) where trial_id = p_trial and user_id = m.user_id returning penalties into pen;
    trust := greatest(0, tr.judge_trust - 1);
    update trials set judge_trust = trust where id = p_trial;
    perform _trial_sys(p_trial, uid, 'Objecion rechazada' || case when pen is not null then ' (penalizacion ' || pen || '/5)' else '' end);
    if trust = 0 then perform _trial_finish(p_trial, uid, 'nulo', 'La paciencia del juez se agoto: juicio nulo'); end if;
  end if;
  return jsonb_build_object('ok', true, 'judge_trust', coalesce(trust, tr.judge_trust));
end $$;

-- ---------- pruebas ----------
create or replace function public.trial_add_evidence(p_trial bigint, p_title text, p_descr text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype; t text := btrim(coalesce(p_title, '')); d text := btrim(coalesce(p_descr, '')); eid bigint;
begin
  if char_length(t) not between 1 and 60 or char_length(d) > 300 then raise exception 'datos no validos'; end if;
  select * into tr from trials where id = p_trial for update;
  if not found or tr.status <> 'open' then raise exception 'juicio no abierto'; end if;
  if not exists (select 1 from trial_roles where trial_id = p_trial and user_id = uid and role in ('fiscal','defensa','juez')) then raise exception 'rol no permitido'; end if;
  if (select count(*) from trial_evidence where trial_id = p_trial) >= 30 then raise exception 'maximo de pruebas'; end if;
  insert into trial_evidence(trial_id, title, descr, added_by) values (p_trial, t, d, uid) returning id into eid;
  perform _trial_sys(p_trial, uid, 'Nueva prueba: ' || t, eid);
  return jsonb_build_object('id', eid);
end $$;

-- ---------- cerrar ----------
create or replace function public.trial_close(p_trial bigint, p_verdict text, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype; t text := btrim(coalesce(p_text, ''));
begin
  if p_verdict not in ('culpable','inocente','nulo') or char_length(t) > 300 then raise exception 'datos no validos'; end if;
  select * into tr from trials where id = p_trial for update;
  if not found or tr.status <> 'open' then raise exception 'juicio no abierto'; end if;
  if not public.is_admin() and not exists (select 1 from trial_roles where trial_id = p_trial and user_id = uid and role = 'juez')
     and not (tr.creator_id = uid and not exists (select 1 from trial_roles where trial_id = p_trial and role = 'juez')) then raise exception 'solo el juez'; end if;
  perform _trial_finish(p_trial, uid, p_verdict, t);
  return jsonb_build_object('ok', true);
end $$;

-- anti-bloqueo: cualquier jugador con rol cierra como nulo un juicio open pasadas 6 h desde opened_at
create or replace function public.trial_close_stale(p_trial bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._trial_actor(); tr trials%rowtype;
begin
  select * into tr from trials where id = p_trial for update;
  if not found or tr.status <> 'open' then raise exception 'juicio no abierto'; end if;
  if not exists (select 1 from trial_roles where trial_id = p_trial and user_id = uid) then raise exception 'sin rol'; end if;
  if tr.opened_at > now() - interval '6 hours' then raise exception 'aun no caducado'; end if;
  perform _trial_finish(p_trial, uid, 'nulo', 'Juicio caducado (6 h): nulo');
  return jsonb_build_object('ok', true);
end $$;

-- ---------- permisos ----------
revoke all on function public.trial_propose(text, text, text, text) from public, anon;
revoke all on function public.trial_vote(bigint, boolean) from public, anon;
revoke all on function public.trial_admin_force(bigint, text) from public, anon;
revoke all on function public.trial_open(bigint) from public, anon;
revoke all on function public.trial_claim_role(bigint, text, text) from public, anon;
revoke all on function public.trial_release_role(bigint) from public, anon;
revoke all on function public.trial_say(bigint, text, text, bigint) from public, anon;
revoke all on function public.trial_rule_objection(bigint, bigint, boolean) from public, anon;
revoke all on function public.trial_add_evidence(bigint, text, text) from public, anon;
revoke all on function public.trial_close(bigint, text, text) from public, anon;
revoke all on function public.trial_close_stale(bigint) from public, anon;
grant execute on function public.trial_propose(text, text, text, text) to authenticated;
grant execute on function public.trial_vote(bigint, boolean) to authenticated;
grant execute on function public.trial_admin_force(bigint, text) to authenticated;
grant execute on function public.trial_open(bigint) to authenticated;
grant execute on function public.trial_claim_role(bigint, text, text) to authenticated;
grant execute on function public.trial_release_role(bigint) to authenticated;
grant execute on function public.trial_say(bigint, text, text, bigint) to authenticated;
grant execute on function public.trial_rule_objection(bigint, bigint, boolean) to authenticated;
grant execute on function public.trial_add_evidence(bigint, text, text) to authenticated;
grant execute on function public.trial_close(bigint, text, text) to authenticated;
grant execute on function public.trial_close_stale(bigint) to authenticated;

alter table public.trial_messages replica identity full;   -- UPDATE de ruling con old/new completos
alter table public.trial_roles replica identity full;   -- para que el DELETE (soltar rol) llegue filtrado por trial_id
do $$ begin alter publication supabase_realtime add table public.trials;        exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.trial_votes;    exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.trial_roles;    exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.trial_evidence; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.trial_messages; exception when duplicate_object then null; end $$;
