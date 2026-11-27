-- Migración 003 (Fase 2): agenda. No modifica sagi_bd.sql.
USE sagi;

-- Una visita cancelada no debe bloquear el horario (el UNIQUE original la contaba).
-- horario_activo vale 1 mientras la visita está vigente y NULL al cancelarla; como los NULL
-- no chocan en un UNIQUE, el respaldo de RF-15 solo aplica a visitas activas.
ALTER TABLE visita
  ADD COLUMN horario_activo TINYINT AS (IF(estatus = 'CANCELADA', NULL, 1)) VIRTUAL,
  ADD COLUMN recordatorio_enviado BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE visita ADD CONSTRAINT uq_visita_horario_activo UNIQUE (asesor_id, fecha, hora, horario_activo);
ALTER TABLE visita DROP INDEX uq_visita_horario;
