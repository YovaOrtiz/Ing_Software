-- Migración 007 (Fase 6): automatización y auditoría. No modifica sagi_bd.sql.
USE sagi;

-- RF-10: aviso por propiedad publicada sin ofertas. Se guarda cuándo se avisó para no repetirlo a diario.
ALTER TABLE propiedad ADD COLUMN aviso_sin_ofertas_en DATETIME NULL;

-- RNF-04: recordatorio de pago antes del vencimiento, una sola vez por cobro.
ALTER TABLE pago_renta ADD COLUMN recordatorio_enviado BOOLEAN NOT NULL DEFAULT FALSE;
