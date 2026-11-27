-- Migración 006 (Fase 5): crédito hipotecario y rentas con administración. No modifica sagi_bd.sql.
USE sagi;

-- Decisión de pagar de contado tras un crédito rechazado (Reglas de flujo: "se cancela, se paga de contado
-- o se hace nueva solicitud").
ALTER TABLE operacion_venta ADD COLUMN pago_contado BOOLEAN NOT NULL DEFAULT FALSE;

-- Respaldo en la BD: una sola solicitud en trámite y una sola aprobada por operación, aunque dos clics
-- lleguen a la vez. Los NULL no chocan en un UNIQUE, así que una solicitud rechazada deja de contar.
ALTER TABLE solicitud_credito
  ADD COLUMN en_tramite TINYINT AS (IF(estatus IN ('ENVIADA','EN_EVALUACION'), 1, NULL)) VIRTUAL,
  ADD COLUMN aprobada   TINYINT AS (IF(estatus = 'APROBADA', 1, NULL)) VIRTUAL;
ALTER TABLE solicitud_credito ADD CONSTRAINT uq_cred_en_tramite UNIQUE (operacion_id, en_tramite);
ALTER TABLE solicitud_credito ADD CONSTRAINT uq_cred_aprobada   UNIQUE (operacion_id, aprobada);
