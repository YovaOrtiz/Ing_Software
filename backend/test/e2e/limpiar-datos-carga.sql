-- Borra los datos sintéticos de datos-carga.sql y lo que las pruebas de carga generaron con ellos.
-- SOLO en una base de DESARROLLO. Los avisos del dueño y del asesor de la ventana reciente también se
-- limpian (las pruebas generan decenas); ajusta el intervalo si tardaste más de 40 minutos.
DELETE n FROM notificacion n JOIN usuario u ON u.id = n.usuario_id WHERE u.correo LIKE 'carga%@sagi.test';
DELETE FROM notificacion
 WHERE fecha >= NOW() - INTERVAL 40 MINUTE
   AND asunto IN ('Nueva oferta', 'Recibiste una oferta', 'Recibimos tu oferta', '¡Tu oferta fue aceptada!',
                  'Tu oferta no fue aceptada', 'Nueva propiedad que te puede interesar');
DELETE o FROM oferta o JOIN propiedad p ON p.id = o.propiedad_id WHERE p.direccion LIKE 'CARGA-PRUEBA%';
DELETE FROM propiedad WHERE direccion LIKE 'CARGA-PRUEBA%';
DELETE FROM cliente WHERE nombre LIKE 'Comprador Carga%';
DELETE FROM usuario WHERE correo LIKE 'carga%@sagi.test';

SELECT (SELECT COUNT(*) FROM propiedad WHERE direccion LIKE 'CARGA-PRUEBA%') AS propiedades_sinteticas,
       (SELECT COUNT(*) FROM usuario WHERE correo LIKE 'carga%@sagi.test') AS usuarios_sinteticos;
