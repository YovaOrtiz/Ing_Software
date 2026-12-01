-- Migración 014: el cliente contacta DIRECTO al asesor; el Gerente deja de ser un paso obligatorio y supervisa.
-- Antes una solicitud de contacto (y las ofertas del cliente) esperaban la confirmación del Gerente aunque la
-- propiedad ya tenía asesor. Ahora toda solicitud nace confirmada y le llega al asesor de inmediato.
--  · solicitud_contacto.escalada_en: cuándo se avisó al Gerente de que un cliente lleva 24 h sin visita agendada
--    (una sola vez). La columna confirmada_por_gerente se CONSERVA para no romper el esquema, pero ya no bloquea nada.
--  · Las solicitudes que hoy esperan confirmación se marcan como confirmadas para que sus asesores las vean.
--  · Se actualiza la descripción del permiso solicitudes.confirmar (el Gerente supervisa y reasigna).
-- Idempotente: se puede correr más de una vez.
USE sagi;

ALTER TABLE solicitud_contacto
  ADD COLUMN IF NOT EXISTS escalada_en DATETIME NULL AFTER fecha_confirmacion;

UPDATE solicitud_contacto
SET confirmada_por_gerente = 1,
    fecha_confirmacion = COALESCE(fecha_confirmacion, NOW())
WHERE confirmada_por_gerente = 0;

UPDATE permiso
SET descripcion = 'Supervisar las solicitudes de contacto de los clientes de su plaza y reasignar al asesor'
WHERE codigo = 'solicitudes.confirmar';
