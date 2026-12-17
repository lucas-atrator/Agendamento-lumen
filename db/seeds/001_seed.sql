-- Dados iniciais do Lúmen Espaço de Beleza.
-- Um único acesso compartilhado pelas duas sócias. Troque o e-mail pelo real antes de publicar.
insert into users (id, name, email, role, active, "needsPasswordChange") values
  ('usr-1', 'Enilma e Luciana', 'lumen@lumen.demo', 'Administrador', true, true)
on conflict (id) do nothing;

insert into professionals (
  id, name, specialty, phone, email, color, active,
  "workingHoursStart", "workingHoursEnd", "workingDays", "defaultDuration",
  notes, "calAccountType", timezone, "calConnected"
) values
  ('prof-1', 'Enilma', 'Cabeleireira', '(83) 99614-1570', 'enilma@lumen.demo',
   '#B08C2C', true, '09:00', '19:00', '[2,3,4,5,6]', 60,
   'Fundadora do Lúmen.', 'individual', 'America/Sao_Paulo', false),
  ('prof-2', 'Luciana', 'Cabeleireira', '(83) 99614-1570', 'luciana@lumen.demo',
   '#2b2410', true, '09:00', '19:00', '[2,3,4,5,6]', 60,
   'Fundadora do Lúmen.', 'individual', 'America/Sao_Paulo', false)
on conflict (id) do nothing;

insert into clinic_settings (
  id, "workingHoursStart", "workingHoursEnd", "workingDays", "defaultDuration", "gapDuration",
  "appointmentTypes", "clinicName", "clinicPhone", "clinicEmail", "clinicAddress", timezone, "calAccountType"
) values (
  'default', '09:00', '19:00', '[2,3,4,5,6]', 60, 15,
  '["Corte","Escova","Selagem","Botox Capilar","Mechas","Morena Iluminada","Coloração","Hidratação","Nutrição","Reconstrução","Tratamento 3D","Cauterização"]',
  'Lúmen Espaço de Beleza',
  '(83) 99614-1570',
  'contato@lumen.demo',
  'Rua Joamir Severino dos Santos, 357 - Valentina, João Pessoa - PB',
  'America/Sao_Paulo',
  'individual'
)
on conflict (id) do nothing;
