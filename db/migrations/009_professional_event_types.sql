-- Tipos de atendimento por profissional (30 min e 1 h), compartilhado entre o app e o n8n.
create table if not exists professional_event_types (
  id serial primary key,
  professional_id text not null references professionals(id) on delete cascade,
  kind text not null check (kind in ('curta', 'longa')),
  name text not null,
  duration_minutes integer not null,
  cal_event_type_id integer not null unique,
  cal_slug text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Tipos de atendimento de cada profissional sao cadastrados quando o Cal.com for conectado.
