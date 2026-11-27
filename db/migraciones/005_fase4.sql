-- Migración 005 (Fase 4): reglas de ofertas con respaldo en la BD. No modifica sagi_bd.sql.
USE sagi;

-- Una oferta "activa" (pendiente, con contraoferta o aceptada) por cliente y propiedad.
-- Los NULL no chocan en un UNIQUE: una oferta rechazada o desistida deja de contar.
-- Una sola oferta ACEPTADA por propiedad, aunque dos aceptaciones lleguen a la vez.
ALTER TABLE oferta
  ADD COLUMN activa   TINYINT AS (IF(estatus IN ('PENDIENTE','CONTRAOFERTA','ACEPTADA'), 1, NULL)) VIRTUAL,
  ADD COLUMN aceptada TINYINT AS (IF(estatus = 'ACEPTADA', 1, NULL)) VIRTUAL;
ALTER TABLE oferta ADD CONSTRAINT uq_oferta_activa   UNIQUE (cliente_id, propiedad_id, activa);
ALTER TABLE oferta ADD CONSTRAINT uq_oferta_aceptada UNIQUE (propiedad_id, aceptada);

-- Motivo cuando el cierre se pospone (ext. 13b); la cancelación usa motivo_cancelacion.
ALTER TABLE operacion ADD COLUMN motivo_posposicion VARCHAR(255) NULL;
