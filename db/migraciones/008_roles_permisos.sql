-- Migración 008: roles y permisos en la base de datos.
-- Antes: usuario.rol era un ENUM fijo y los permisos estaban escritos en el código (@Roles).
-- Ahora: un rol es una FILA (tabla rol), sus permisos son filas (rol_permiso) y se pueden crear roles
-- nuevos con un INSERT, sin tocar el código. Los 8 roles originales conservan EXACTAMENTE el acceso que tenían.
USE sagi;

CREATE TABLE rol (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  codigo       VARCHAR(40)  NOT NULL UNIQUE,        -- identificador estable, p. ej. ASESOR
  nombre       VARCHAR(80)  NOT NULL,               -- lo que ve la persona
  descripcion  VARCHAR(255) NULL,                   -- frase de bienvenida en el inicio
  de_sistema   BOOLEAN NOT NULL DEFAULT FALSE,      -- los 8 originales: el sistema depende de ellos
  activo       BOOLEAN NOT NULL DEFAULT TRUE        -- un rol inactivo no deja entrar a sus usuarios
) ENGINE=InnoDB;

CREATE TABLE permiso (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  codigo       VARCHAR(60)  NOT NULL UNIQUE,        -- p. ej. ofertas.gestionar (lo piden las rutas del backend)
  descripcion  VARCHAR(160) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE rol_permiso (
  rol_id       INT NOT NULL,
  permiso_id   INT NOT NULL,
  PRIMARY KEY (rol_id, permiso_id),
  CONSTRAINT fk_rp_rol     FOREIGN KEY (rol_id)     REFERENCES rol(id)     ON DELETE CASCADE,
  CONSTRAINT fk_rp_permiso FOREIGN KEY (permiso_id) REFERENCES permiso(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---- Los 8 roles originales ----
INSERT INTO rol (codigo, nombre, descripcion, de_sistema) VALUES
 ('DUENO_CLIENTE',              'Dueño / Cliente',                          '¿Qué quieres hacer hoy?', TRUE),
 ('ASESOR',                     'Asesor inmobiliario',                      'Esto es lo que sigue', TRUE),
 ('GERENTE_PLAZA',              'Gerente de plaza',                         'Tu plaza', TRUE),
 ('SECRETARIA',                 'Secretaria',                               'Tu agenda', TRUE),
 ('AREA_LEGAL',                 'Área Legal',                               'Documentos por revisar', TRUE),
 ('GERENCIA_COMERCIAL',         'Gerencia Comercial',                       'Reportes y comisiones', TRUE),
 ('GERENCIA_ADMIN_PROPIEDADES', 'Gerencia de Administración de Propiedades','Rentas con administración', TRUE),
 ('DIRECCION_GENERAL',          'Dirección General',                        'Resumen', TRUE);

-- ---- Permisos: uno por capacidad; cada ruta del backend pide uno ----
INSERT INTO permiso (codigo, descripcion) VALUES
 ('propiedades.registrar',  'Registrar su propiedad y seguir su avance'),
 ('catalogo.consultar',     'Buscar en el catálogo y guardar búsquedas con alerta'),
 ('contacto.solicitar',     'Pedir que un asesor lo contacte por una propiedad'),
 ('ofertas.presentar',      'Presentar ofertas y responder contraofertas'),
 ('plaza.administrar',      'Ver su plaza y asignar asesores'),
 ('solicitudes.confirmar',  'Confirmar las solicitudes de contacto de los clientes'),
 ('casos.atender',          'Ver los casos y las visitas asignadas'),
 ('valoracion.gestionar',   'Valorar, documentar y publicar propiedades'),
 ('interesados.atender',    'Atender a los clientes interesados'),
 ('ofertas.gestionar',      'Transmitir ofertas al dueño y registrar su decisión'),
 ('operaciones.gestionar',  'Llevar el expediente y formalizar operaciones'),
 ('creditos.gestionar',     'Solicitar crédito hipotecario a la financiera'),
 ('agenda.gestionar',       'Agendar y confirmar visitas de valoración'),
 ('legal.revisar',          'Aprobar o rechazar documentos legales'),
 ('archivos.ver',           'Abrir fotografías y documentos de las propiedades a su alcance'),
 ('comisiones.consultar',   'Consultar los porcentajes de comisión'),
 ('comisiones.definir',     'Definir los porcentajes de comisión'),
 ('reportes.ver',           'Ver los reportes de propiedades, operaciones e ingresos'),
 ('contratos.administrar',  'Administrar rentas: cobros, pagos y atrasos');

-- ---- Qué puede hacer cada rol (reproduce el acceso anterior, ruta por ruta) ----
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM rol r JOIN permiso p ON (r.codigo, p.codigo) IN (
 ('DUENO_CLIENTE','propiedades.registrar'), ('DUENO_CLIENTE','catalogo.consultar'), ('DUENO_CLIENTE','contacto.solicitar'),
 ('DUENO_CLIENTE','ofertas.presentar'),     ('DUENO_CLIENTE','archivos.ver'),
 ('ASESOR','casos.atender'), ('ASESOR','valoracion.gestionar'), ('ASESOR','interesados.atender'), ('ASESOR','ofertas.gestionar'),
 ('ASESOR','operaciones.gestionar'), ('ASESOR','creditos.gestionar'), ('ASESOR','archivos.ver'),
 ('GERENTE_PLAZA','plaza.administrar'), ('GERENTE_PLAZA','solicitudes.confirmar'), ('GERENTE_PLAZA','archivos.ver'),
 ('SECRETARIA','agenda.gestionar'),
 ('AREA_LEGAL','legal.revisar'), ('AREA_LEGAL','archivos.ver'),
 ('GERENCIA_COMERCIAL','comisiones.consultar'), ('GERENCIA_COMERCIAL','comisiones.definir'), ('GERENCIA_COMERCIAL','reportes.ver'),
 ('GERENCIA_ADMIN_PROPIEDADES','contratos.administrar'),
 ('DIRECCION_GENERAL','comisiones.consultar'), ('DIRECCION_GENERAL','reportes.ver')
);

-- ---- usuario.rol (ENUM) → usuario.rol_id (clave foránea) ----
ALTER TABLE usuario ADD COLUMN rol_id INT NULL AFTER hash_contrasena;
UPDATE usuario u JOIN rol r ON r.codigo = u.rol SET u.rol_id = r.id;
ALTER TABLE usuario
  MODIFY COLUMN rol_id INT NOT NULL,
  ADD CONSTRAINT fk_usuario_rol FOREIGN KEY (rol_id) REFERENCES rol(id),
  DROP COLUMN rol;
CREATE INDEX ix_usuario_rol ON usuario (rol_id);
