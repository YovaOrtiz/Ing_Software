-- Datos SINTÉTICOS para las pruebas de carga (carga.cjs). SOLO en una base de DESARROLLO.
--   docker exec -i sagi_mariadb mariadb -uroot -p"$DB_ROOT_PASSWORD" sagi < backend/test/e2e/datos-carga.sql
-- Al terminar, bórralos con limpiar-datos-carga.sql.
--
-- Crea 5,000 propiedades publicadas (marca: direccion 'CARGA-PRUEBA n') ligadas al dueño cliente@sagi.test
-- y al asesor 1 / plaza 1 del seed, y 40 compradores (carga1@ … carga40@sagi.test) con hash falso: solo
-- sirven con tokens firmados por las pruebas, no pueden iniciar sesión.
SET @dueno = (SELECT c.id FROM cliente c JOIN usuario u ON u.id = c.usuario_id WHERE u.correo = 'cliente@sagi.test');

INSERT INTO propiedad (dueno_id, asesor_id, plaza_id, direccion, colonia, ciudad, tipo_inmueble, tipo_operacion,
                       precio, monto_renta, con_administracion, descripcion, estatus, fecha_publicacion)
SELECT @dueno, 1, 1, CONCAT('CARGA-PRUEBA ', seq),
       ELT(1 + seq % 8, 'Centro', 'Tres Ríos', 'Las Quintas', 'Chapultepec', 'Humaya', 'Guadalupe', 'Montebello', 'Cañadas'),
       ELT(1 + seq % 4, 'Culiacán', 'Culiacán', 'Mazatlán', 'Los Mochis'),
       ELT(1 + seq % 6, 'CASA', 'DEPARTAMENTO', 'TERRENO', 'LOCAL', 'OFICINA', 'BODEGA'),
       IF(seq % 3 = 0, 'RENTA', 'VENTA'),
       IF(seq % 3 = 0, NULL, 500000 + (seq * 7919) % 7500000),
       IF(seq % 3 = 0, 4000 + (seq * 131) % 36000, NULL),
       (seq % 3 = 0 AND seq % 2 = 0),               -- solo las rentas pueden tener administración (restricción ck_prop_admin)
       'Propiedad sintética para pruebas de carga', 'PUBLICADA',
       DATE_SUB(CURDATE(), INTERVAL seq % 90 DAY)
FROM seq_1_to_5000;

INSERT INTO usuario (correo, hash_contrasena, rol_id)
SELECT CONCAT('carga', seq, '@sagi.test'), '$argon2id$prueba', (SELECT id FROM rol WHERE codigo = 'DUENO_CLIENTE') FROM seq_1_to_40;

INSERT INTO cliente (usuario_id, nombre, telefono, correo)
SELECT u.id, CONCAT('Comprador Carga ', u.id), '6671112233', u.correo FROM usuario u WHERE u.correo LIKE 'carga%@sagi.test';

SELECT COUNT(*) AS propiedades_sinteticas FROM propiedad WHERE direccion LIKE 'CARGA-PRUEBA%';
SELECT COUNT(*) AS compradores_sinteticos FROM cliente WHERE nombre LIKE 'Comprador Carga%';
