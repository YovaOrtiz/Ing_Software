-- Migración 012: Gerencia Comercial responde las solicitudes de ciudades sin plaza.
-- Cuando un dueño registra una propiedad en una ciudad donde SAGI no tiene plaza, nadie podía atenderla.
-- Ahora Gerencia Comercial puede RECHAZARLA (el dueño recibe el aviso y la ve «Rechazada», con las ciudades
-- donde sí hay plaza) o ASIGNARLA a una plaza existente (si solo escribió mal la ciudad).
--  · estatus nuevo de la propiedad: RECHAZADA (se agrega al final de la lista; no cambia ningún dato existente);
--  · permiso nuevo `plazas.resolver`, que se le da a Gerencia Comercial.
USE sagi;

ALTER TABLE propiedad
  MODIFY estatus ENUM('REGISTRADA','ASIGNADA','VALORADA','EN_PAUSA','PUBLICADA','EN_NEGOCIACION',
                      'VENDIDA','RENTADA','CANCELADA','RECHAZADA') NOT NULL DEFAULT 'REGISTRADA';

INSERT IGNORE INTO permiso (codigo, descripcion) VALUES
 ('plazas.resolver', 'Responder las solicitudes de ciudades sin plaza: asignarlas a una plaza o rechazarlas');

INSERT IGNORE INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM rol r JOIN permiso p ON p.codigo = 'plazas.resolver'
WHERE r.codigo = 'GERENCIA_COMERCIAL';
