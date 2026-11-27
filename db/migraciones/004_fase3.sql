-- Migración 004 (Fase 3): una solicitud de contacto por cliente y propiedad (CU-03/04 ext. 2a).
-- Respaldo en la BD: si dos clics simultáneos llegan a la vez, solo uno se guarda.
USE sagi;

ALTER TABLE solicitud_contacto
  ADD CONSTRAINT uq_sc_cliente_prop UNIQUE (cliente_id, propiedad_id);
