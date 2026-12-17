-- Visao somente leitura para o bot de WhatsApp (n8n) reconhecer a cliente pelo telefone.
-- A chave phone_key e o DDD mais os 8 ultimos digitos, para casar numeros com e sem o 9 extra.
CREATE OR REPLACE VIEW bot_patient_context AS
WITH base AS (
  SELECT pt.*,
         regexp_replace(coalesce(pt."normalizedPhone", pt.phone), '\D', '', 'g') AS digits
  FROM patients pt
), nat AS (
  SELECT base.*,
         CASE WHEN base.digits ~ '^55' AND length(base.digits) >= 12 THEN substr(base.digits, 3) ELSE base.digits END AS national
  FROM base
)
SELECT
  nat.id AS patient_id,
  nat.name,
  nat.email,
  nat.insurance,
  nat."importantNotes" AS important_notes,
  nat."quickNotes" AS quick_notes,
  nat."absencesCount" AS absences,
  CASE WHEN length(nat.national) >= 10 THEN substr(nat.national, 1, 2) || right(nat.national, 8) END AS phone_key,
  (SELECT coalesce(json_agg(json_build_object(
            'date', a.date, 'time', a.time, 'doctor', pr.name, 'type', a.type,
            'status', a.status, 'confirmation', a."confirmationStatus", 'insurance', a.insurance
          ) ORDER BY a.date, a.time), '[]'::json)
     FROM appointments_cache a
     LEFT JOIN professionals pr ON pr.id = a."professionalId"
    WHERE a."patientId" = nat.id AND a.status <> 'Cancelado'
      AND a.date >= (now() AT TIME ZONE 'America/Fortaleza')::date::text) AS upcoming,
  (SELECT coalesce(json_agg(z.item), '[]'::json) FROM (
     SELECT json_build_object('date', a.date, 'doctor', pr.name, 'type', a.type, 'status', a.status) AS item
       FROM appointments_cache a
       LEFT JOIN professionals pr ON pr.id = a."professionalId"
      WHERE a."patientId" = nat.id AND a.status <> 'Cancelado'
        AND a.date < (now() AT TIME ZONE 'America/Fortaleza')::date::text
      ORDER BY a.date DESC, a.time DESC LIMIT 3) z) AS recent,
  (SELECT string_agg(y.notes, ' | ') FROM (
     SELECT a.notes FROM appointments_cache a
      WHERE a."patientId" = nat.id AND a.notes <> ''
      ORDER BY a.date DESC, a.time DESC LIMIT 3) y) AS appointment_notes,
  (SELECT coalesce(json_agg(json_build_object('title', c.title, 'description', c.description, 'due', c."dueDate")), '[]'::json)
     FROM clinical_reminders c
    WHERE c."patientId" = nat.id AND c.status = 'Aberto') AS open_reminders
FROM nat;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'n8n_ro') THEN
    GRANT SELECT ON bot_patient_context TO n8n_ro;
  END IF;
END $$;
