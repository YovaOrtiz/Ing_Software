-- Migración 013: cada aviso lleva su enlace.
-- Los avisos (la campana) eran solo texto: no se podían abrir. Ahora cada aviso nuevo guarda la ruta de la
-- pantalla a la que pertenece (por ejemplo /casos/12 para el asesor o /gerente/propiedades/12 para el gerente),
-- calculada por el servidor para CADA destinatario, y al tocarlo la aplicación lo lleva ahí.
-- Los avisos anteriores quedan sin enlace (NULL) y siguen viéndose como texto.
USE sagi;

ALTER TABLE notificacion
  ADD COLUMN IF NOT EXISTS enlace VARCHAR(200) NULL AFTER mensaje;
