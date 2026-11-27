-- Migración 001: tablas auxiliares que el diseño no cubría. No modifica sagi_bd.sql.
USE sagi;

-- Sesiones: refresh tokens rotativos y revocables (RNF-06)
CREATE TABLE refresh_token (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NOT NULL,
  hash_token  CHAR(64) NOT NULL UNIQUE,            -- SHA-256 del token; nunca el token en claro
  expira      DATETIME NOT NULL,
  revocado    BOOLEAN NOT NULL DEFAULT FALSE,
  creado      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rt_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE INDEX ix_rt_usuario ON refresh_token (usuario_id, revocado);

-- Bitácora de accesos: inicios de sesión y consulta de documentos (RNF-06)
CREATE TABLE bitacora_acceso (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NULL,                            -- NULL si el correo no existe
  correo      VARCHAR(120) NULL,
  evento      ENUM('LOGIN_OK','LOGIN_FALLIDO','LOGOUT','ACCESO_DOCUMENTO') NOT NULL,
  ip          VARCHAR(45) NULL,
  detalle     VARCHAR(255) NULL,
  fecha       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ba_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE SET NULL
) ENGINE=InnoDB;
CREATE INDEX ix_ba_correo_fecha ON bitacora_acceso (correo, evento, fecha);

-- RF-09: historial de ediciones de la ficha (precio, fotos, descripción)
CREATE TABLE historial_edicion (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  propiedad_id    INT NOT NULL,
  usuario_id      INT NOT NULL,
  fecha           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  campo           VARCHAR(40) NOT NULL,
  valor_anterior  TEXT NULL,
  valor_nuevo     TEXT NULL,
  CONSTRAINT fk_he_prop    FOREIGN KEY (propiedad_id) REFERENCES propiedad(id) ON DELETE CASCADE,
  CONSTRAINT fk_he_usuario FOREIGN KEY (usuario_id)   REFERENCES usuario(id)
) ENGINE=InnoDB;
CREATE INDEX ix_he_prop ON historial_edicion (propiedad_id, fecha);

-- El Gerente confirma o reasigna antes de avisar al Asesor (CU-03/04 pasos 3-5)
ALTER TABLE solicitud_contacto
  ADD COLUMN confirmada_por_gerente BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN fecha_confirmacion DATETIME NULL;

-- Recordatorio de oferta sin respuesta (ext. 10a)
ALTER TABLE oferta ADD COLUMN fecha_ultimo_recordatorio DATETIME NULL;
