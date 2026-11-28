-- Migración 009: motivo interno de las reasignaciones.
-- Cuando el Gerente cambia de asesor una propiedad debe decir por qué (vacaciones, incapacidad, etc.).
-- Va en una columna APARTE de `motivo`: `motivo` lo ve también el dueño en su historial, y una
-- incapacidad o un permiso del asesor es información interna que el dueño no debe leer.
USE sagi;

ALTER TABLE cambio_estatus
  ADD COLUMN motivo_interno VARCHAR(255) NULL AFTER motivo;
