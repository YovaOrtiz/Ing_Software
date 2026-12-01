-- Migración 011: el asesor pertenece a la PLAZA, no a la persona del gerente.
-- Antes cada asesor guardaba además `gerente_id`: un dato duplicado que se podía desincronizar con
-- `plaza.gerente_id` (por ejemplo, al cambiar a un gerente de plaza). Ahora hay UNA sola fuente de verdad:
--   asesor.plaza_id  →  plaza.gerente_id
-- El gerente de un asesor es siempre el gerente de SU plaza. Cambiar de gerente una plaza es un solo UPDATE
-- sobre `plaza`, y los asesores se quedan en su plaza.
-- Respaldar antes (db/respaldo.sh): se elimina una columna. Ningún dato se pierde: era igual a plaza.gerente_id.
USE sagi;

ALTER TABLE asesor DROP FOREIGN KEY IF EXISTS fk_asesor_gerente;
ALTER TABLE asesor DROP COLUMN IF EXISTS gerente_id;
