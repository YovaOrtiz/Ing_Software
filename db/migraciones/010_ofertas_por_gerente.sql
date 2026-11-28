-- Migración 010: las ofertas pasan por el Gerente de Plaza (CU-03/04).
-- Desde este cambio, el asesor solo ve una oferta cuando el Gerente ya confirmó la solicitud de
-- contacto de ese cliente para esa propiedad (al ofertar sin ella, el sistema la crea y avisa al Gerente).
-- Las ofertas activas creadas ANTES no tienen solicitud: el asesor dejaría de verlas y el Gerente no
-- tendría nada que confirmar. Se les crea una solicitud ya confirmada, para que sigan como estaban.
-- No cambia la estructura de ninguna tabla. Es idempotente: se puede correr más de una vez.
USE sagi;

INSERT INTO solicitud_contacto (cliente_id, propiedad_id, asesor_id, fecha, mensaje, confirmada_por_gerente, fecha_confirmacion)
SELECT o.cliente_id, o.propiedad_id, p.asesor_id, o.fecha,
       'Oferta anterior al aviso al Gerente (confirmada por la migración 010).', 1, NOW()
FROM oferta o
JOIN propiedad p ON p.id = o.propiedad_id
WHERE o.activa = 1
  AND p.asesor_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM solicitud_contacto s
    WHERE s.cliente_id = o.cliente_id AND s.propiedad_id = o.propiedad_id
  )
GROUP BY o.cliente_id, o.propiedad_id;
