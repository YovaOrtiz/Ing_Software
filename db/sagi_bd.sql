-- =====================================================================
--  SAGI - Sistema de Administración y Gestión Inmobiliaria (Credix)
--  Script de base de datos · MySQL 8.0+ / MariaDB 10.6+ · InnoDB · utf8mb4
--  Equipo 15 · Instituto Tecnológico de Culiacán
--  Derivado del DCD (Actividad 2) con el patrón "Representación de objetos
--  como tablas" e "Identificador de objeto" (Larman, cap. 34).
-- =====================================================================
DROP DATABASE IF EXISTS sagi;
CREATE DATABASE sagi CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci;
USE sagi;

-- ---------------------------------------------------------------
-- 1. Usuarios y personas  (RF-01, RF-02, RNF-06)
-- ---------------------------------------------------------------
CREATE TABLE usuario (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  correo           VARCHAR(120) NOT NULL UNIQUE,
  hash_contrasena  VARCHAR(255) NOT NULL,           -- nunca la contraseña en claro (RNF-06)
  rol              ENUM('DUENO_CLIENTE','ASESOR','GERENTE_PLAZA','SECRETARIA','AREA_LEGAL',
                        'GERENCIA_COMERCIAL','GERENCIA_ADMIN_PROPIEDADES','DIRECCION_GENERAL') NOT NULL,
  activo           BOOLEAN NOT NULL DEFAULT TRUE,
  fecha_registro   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Cliente: la misma persona puede ser dueño (vende/renta) y comprador/arrendatario
CREATE TABLE cliente (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NOT NULL UNIQUE,
  nombre      VARCHAR(120) NOT NULL,
  telefono    VARCHAR(20)  NOT NULL,
  correo      VARCHAR(120) NOT NULL,
  CONSTRAINT fk_cliente_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id)
) ENGINE=InnoDB;

CREATE TABLE gerente_plaza (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NOT NULL UNIQUE,
  nombre      VARCHAR(120) NOT NULL,
  telefono    VARCHAR(20)  NOT NULL,
  correo      VARCHAR(120) NOT NULL,
  CONSTRAINT fk_gerente_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id)
) ENGINE=InnoDB;

CREATE TABLE plaza (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(80) NOT NULL,
  ciudad      VARCHAR(80) NOT NULL UNIQUE,          -- RF-05: la ciudad determina la plaza
  gerente_id  INT NOT NULL,
  CONSTRAINT fk_plaza_gerente FOREIGN KEY (gerente_id) REFERENCES gerente_plaza(id)
) ENGINE=InnoDB;

CREATE TABLE asesor (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id    INT NOT NULL UNIQUE,
  plaza_id      INT NOT NULL,
  gerente_id    INT NOT NULL,                       -- Gerente de Plaza Supervisa Asesor
  nombre        VARCHAR(120) NOT NULL,
  telefono      VARCHAR(20)  NOT NULL,
  correo        VARCHAR(120) NOT NULL,
  carga_actual  INT NOT NULL DEFAULT 0,
  carga_maxima  INT NOT NULL,                       -- la define Gerencia Comercial (tema abierto)
  CONSTRAINT fk_asesor_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id),
  CONSTRAINT fk_asesor_plaza   FOREIGN KEY (plaza_id)   REFERENCES plaza(id),
  CONSTRAINT fk_asesor_gerente FOREIGN KEY (gerente_id) REFERENCES gerente_plaza(id),
  CONSTRAINT ck_asesor_carga CHECK (carga_actual >= 0 AND carga_maxima > 0)
) ENGINE=InnoDB;

CREATE TABLE secretaria (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NOT NULL UNIQUE,
  nombre      VARCHAR(120) NOT NULL,
  telefono    VARCHAR(20)  NOT NULL,
  correo      VARCHAR(120) NOT NULL,
  CONSTRAINT fk_secretaria_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id)
) ENGINE=InnoDB;

CREATE TABLE notario (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  nombre    VARCHAR(120) NOT NULL,
  tipo      ENUM('CREDIX','APORTADO') NOT NULL,      -- de confianza Credix o aportado por la parte
  telefono  VARCHAR(20)
) ENGINE=InnoDB;

CREATE TABLE institucion_financiera (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(120) NOT NULL,
  tipo    ENUM('PROPIA','EXTERNA') NOT NULL          -- PROPIA = CredixSofom
) ENGINE=InnoDB;

-- Atributos de Credix: porcentajes de comisión vigentes (la ERS no fija valores)
CREATE TABLE configuracion_comision (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  porcentaje_asesor  DECIMAL(5,2) NOT NULL,
  porcentaje_credix  DECIMAL(5,2) NOT NULL,
  vigente_desde      DATE NOT NULL,
  CONSTRAINT ck_conf_pct CHECK (porcentaje_asesor BETWEEN 0 AND 100 AND porcentaje_credix BETWEEN 0 AND 100)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 2. Propiedad  (RF-03, RF-04, RF-08, RF-09, RNF-01)
-- ---------------------------------------------------------------
CREATE TABLE propiedad (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  dueno_id            INT NOT NULL,
  asesor_id           INT NULL,                     -- NULL hasta que el Gerente asigna (RF-06)
  plaza_id            INT NULL,                     -- NULL = sin plaza, se escala (ext. 2a)
  direccion           VARCHAR(200) NOT NULL,
  colonia             VARCHAR(100),
  ciudad              VARCHAR(80)  NOT NULL,
  tipo_inmueble       ENUM('CASA','DEPARTAMENTO','TERRENO','LOCAL','OFICINA','BODEGA') NOT NULL,
  tipo_operacion      ENUM('VENTA','RENTA') NOT NULL,
  precio              DECIMAL(14,2) NULL,           -- venta
  monto_renta         DECIMAL(12,2) NULL,           -- renta mensual
  con_administracion  BOOLEAN NOT NULL DEFAULT FALSE,
  descripcion         TEXT,
  condiciones         TEXT,
  estatus             ENUM('REGISTRADA','ASIGNADA','VALORADA','EN_PAUSA','PUBLICADA',
                           'EN_NEGOCIACION','VENDIDA','RENTADA','CANCELADA') NOT NULL DEFAULT 'REGISTRADA',
  fecha_registro      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_publicacion   DATE NULL,
  CONSTRAINT fk_prop_dueno  FOREIGN KEY (dueno_id)  REFERENCES cliente(id),
  CONSTRAINT fk_prop_asesor FOREIGN KEY (asesor_id) REFERENCES asesor(id),
  CONSTRAINT fk_prop_plaza  FOREIGN KEY (plaza_id)  REFERENCES plaza(id),
  CONSTRAINT ck_prop_admin  CHECK (con_administracion = FALSE OR tipo_operacion = 'RENTA'),
  CONSTRAINT ck_prop_montos CHECK ((precio IS NULL OR precio > 0) AND (monto_renta IS NULL OR monto_renta > 0))
) ENGINE=InnoDB;
-- Índices del buscador con filtros combinados (RF-11, RNF-02)
CREATE INDEX ix_prop_busqueda ON propiedad (estatus, tipo_operacion, ciudad, tipo_inmueble);
CREATE INDEX ix_prop_precio   ON propiedad (precio);
CREATE INDEX ix_prop_renta    ON propiedad (monto_renta);

CREATE TABLE fotografia (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  propiedad_id  INT NOT NULL,
  url           VARCHAR(255) NOT NULL,
  descripcion   VARCHAR(200),
  CONSTRAINT fk_foto_prop FOREIGN KEY (propiedad_id) REFERENCES propiedad(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Trazabilidad de estatus y reasignaciones (RNF-01)
CREATE TABLE cambio_estatus (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  propiedad_id      INT NOT NULL,
  usuario_id        INT NOT NULL,                  -- quién hizo el cambio
  fecha             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  estatus_anterior  VARCHAR(20),
  estatus_nuevo     VARCHAR(20) NOT NULL,
  motivo            VARCHAR(255) NOT NULL,
  CONSTRAINT fk_cambio_prop    FOREIGN KEY (propiedad_id) REFERENCES propiedad(id) ON DELETE CASCADE,
  CONSTRAINT fk_cambio_usuario FOREIGN KEY (usuario_id)   REFERENCES usuario(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 3. Agenda, contacto y búsquedas  (RF-12, RF-13, RF-14, RF-15)
-- ---------------------------------------------------------------
CREATE TABLE visita (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  propiedad_id   INT NOT NULL,
  asesor_id      INT NOT NULL,
  secretaria_id  INT NULL,
  cliente_id     INT NULL,                         -- NULL en visitas de valoración (asiste el dueño)
  fecha          DATE NOT NULL,
  hora           TIME NOT NULL,
  motivo         ENUM('VALORACION','VISITA_CLIENTE') NOT NULL,
  estatus        ENUM('PROGRAMADA','CONFIRMADA','REPROGRAMADA','REALIZADA','CANCELADA') NOT NULL DEFAULT 'PROGRAMADA',
  CONSTRAINT fk_visita_prop   FOREIGN KEY (propiedad_id)  REFERENCES propiedad(id),
  CONSTRAINT fk_visita_asesor FOREIGN KEY (asesor_id)     REFERENCES asesor(id),
  CONSTRAINT fk_visita_secre  FOREIGN KEY (secretaria_id) REFERENCES secretaria(id),
  CONSTRAINT fk_visita_cli    FOREIGN KEY (cliente_id)    REFERENCES cliente(id),
  CONSTRAINT uq_visita_horario UNIQUE (asesor_id, fecha, hora)   -- respaldo de RF-15 en la BD
) ENGINE=InnoDB;

CREATE TABLE solicitud_contacto (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id    INT NOT NULL,
  propiedad_id  INT NOT NULL,                      -- una solicitud por propiedad (ext. 2a)
  asesor_id     INT NOT NULL,
  fecha         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  mensaje       VARCHAR(500),
  estatus       ENUM('NUEVA','ATENDIDA','CERRADA') NOT NULL DEFAULT 'NUEVA',
  CONSTRAINT fk_sc_cliente FOREIGN KEY (cliente_id)   REFERENCES cliente(id),
  CONSTRAINT fk_sc_prop    FOREIGN KEY (propiedad_id) REFERENCES propiedad(id),
  CONSTRAINT fk_sc_asesor  FOREIGN KEY (asesor_id)    REFERENCES asesor(id)
) ENGINE=InnoDB;

CREATE TABLE busqueda_guardada (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id          INT NOT NULL,
  tipo_operacion      ENUM('VENTA','RENTA') NULL,
  ciudad              VARCHAR(80) NULL,
  tipo_inmueble       ENUM('CASA','DEPARTAMENTO','TERRENO','LOCAL','OFICINA','BODEGA') NULL,
  precio_min          DECIMAL(14,2) NULL,
  precio_max          DECIMAL(14,2) NULL,
  con_administracion  BOOLEAN NULL,
  alerta_activa       BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_bg_cliente FOREIGN KEY (cliente_id) REFERENCES cliente(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 4. Oferta y operación  (RF-16 a RF-20)
-- ---------------------------------------------------------------
CREATE TABLE oferta (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  propiedad_id        INT NOT NULL,
  cliente_id          INT NOT NULL,
  tipo                ENUM('VENTA','RENTA') NOT NULL,
  monto               DECIMAL(14,2) NOT NULL,
  monto_contraoferta  DECIMAL(14,2) NULL,
  fecha               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  estatus             ENUM('PENDIENTE','ACEPTADA','RECHAZADA','CONTRAOFERTA','DESISTIDA') NOT NULL DEFAULT 'PENDIENTE',
  CONSTRAINT fk_oferta_prop    FOREIGN KEY (propiedad_id) REFERENCES propiedad(id),
  CONSTRAINT fk_oferta_cliente FOREIGN KEY (cliente_id)   REFERENCES cliente(id),
  CONSTRAINT ck_oferta_monto   CHECK (monto > 0)
) ENGINE=InnoDB;
CREATE INDEX ix_oferta_orden ON oferta (propiedad_id, monto, fecha);   -- RF-17

-- Superclase Operacion (herencia de tabla por clase)
CREATE TABLE operacion (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  oferta_id     INT NOT NULL UNIQUE,               -- Oferta Se-formaliza-como Operación (0..1)
  propiedad_id  INT NOT NULL,
  asesor_id     INT NOT NULL,                      -- Asesor Da-seguimiento-a
  notario_id    INT NOT NULL,                      -- Notario Formaliza
  tipo          ENUM('VENTA','ARRENDAMIENTO') NOT NULL,
  fecha_firma   DATE NULL,
  estatus       ENUM('EN_PROCESO','FORMALIZADA','CANCELADA','POSPUESTA') NOT NULL DEFAULT 'EN_PROCESO',
  motivo_cancelacion VARCHAR(255) NULL,            -- ext. 13b: se documenta el motivo
  CONSTRAINT fk_op_oferta  FOREIGN KEY (oferta_id)    REFERENCES oferta(id),
  CONSTRAINT fk_op_prop    FOREIGN KEY (propiedad_id) REFERENCES propiedad(id),
  CONSTRAINT fk_op_asesor  FOREIGN KEY (asesor_id)    REFERENCES asesor(id),
  CONSTRAINT fk_op_notario FOREIGN KEY (notario_id)   REFERENCES notario(id)
) ENGINE=InnoDB;

CREATE TABLE operacion_venta (
  operacion_id    INT PRIMARY KEY,
  precio_pactado  DECIMAL(14,2) NOT NULL,
  CONSTRAINT fk_opv_op FOREIGN KEY (operacion_id) REFERENCES operacion(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE operacion_arrendamiento (
  operacion_id        INT PRIMARY KEY,
  fecha_inicio        DATE NOT NULL,
  monto_renta         DECIMAL(12,2) NOT NULL,
  plazo_meses         INT NOT NULL,
  deposito            DECIMAL(12,2) NULL,
  con_administracion  BOOLEAN NOT NULL,
  CONSTRAINT fk_opa_op FOREIGN KEY (operacion_id) REFERENCES operacion(id) ON DELETE CASCADE,
  CONSTRAINT ck_opa_plazo CHECK (plazo_meses > 0)
) ENGINE=InnoDB;

-- Documento: pertenece a UNA propiedad, oferta u operación (RF-19, RNF-03)
CREATE TABLE documento (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  propiedad_id    INT NULL,
  oferta_id       INT NULL,
  operacion_id    INT NULL,
  tipo            ENUM('ESCRITURA','PREDIAL','CERTIFICADO_GRAVAMEN','IDENTIFICACION','COMPROBANTE_INGRESOS',
                       'REFERENCIA','AVAL','CONTRATO','OTRO') NOT NULL,
  archivo_url     VARCHAR(255) NOT NULL,
  estatus         ENUM('PENDIENTE','APROBADO','RECHAZADO') NOT NULL DEFAULT 'PENDIENTE',
  observaciones   VARCHAR(500),
  revisado_por    INT NULL,                        -- usuario del Área Legal
  fecha_revision  DATETIME NULL,
  CONSTRAINT fk_doc_prop    FOREIGN KEY (propiedad_id) REFERENCES propiedad(id),
  CONSTRAINT fk_doc_oferta  FOREIGN KEY (oferta_id)    REFERENCES oferta(id),
  CONSTRAINT fk_doc_op      FOREIGN KEY (operacion_id) REFERENCES operacion(id),
  CONSTRAINT fk_doc_revisor FOREIGN KEY (revisado_por) REFERENCES usuario(id),
  CONSTRAINT ck_doc_duenio CHECK ((propiedad_id IS NOT NULL) + (oferta_id IS NOT NULL) + (operacion_id IS NOT NULL) = 1)
) ENGINE=InnoDB;

CREATE TABLE comision (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  operacion_id  INT NOT NULL,
  beneficiario  ENUM('ASESOR','CREDIX') NOT NULL,
  asesor_id     INT NULL,                          -- obligatorio cuando beneficiario = ASESOR
  porcentaje    DECIMAL(5,2) NOT NULL,
  monto         DECIMAL(14,2) NOT NULL,
  es_excepcion  BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_com_op     FOREIGN KEY (operacion_id) REFERENCES operacion(id) ON DELETE CASCADE,
  CONSTRAINT fk_com_asesor FOREIGN KEY (asesor_id)    REFERENCES asesor(id),
  CONSTRAINT uq_com_benef  UNIQUE (operacion_id, beneficiario),
  CONSTRAINT ck_com_asesor CHECK (beneficiario = 'CREDIX' OR asesor_id IS NOT NULL)
) ENGINE=InnoDB;

-- Cobro mensual de rentas con administración (RF-22, RNF-04)
CREATE TABLE pago_renta (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  operacion_id  INT NOT NULL,
  periodo       CHAR(7) NOT NULL,                  -- 'AAAA-MM'
  fecha_limite  DATE NOT NULL,
  monto         DECIMAL(12,2) NOT NULL,
  fecha_pago    DATE NULL,
  estatus       ENUM('PENDIENTE','PAGADO','ATRASADO') NOT NULL DEFAULT 'PENDIENTE',
  CONSTRAINT fk_pago_op FOREIGN KEY (operacion_id) REFERENCES operacion_arrendamiento(operacion_id) ON DELETE CASCADE,
  CONSTRAINT uq_pago_periodo UNIQUE (operacion_id, periodo)
) ENGINE=InnoDB;

-- Crédito hipotecario (RF-21, RNF-08)
CREATE TABLE solicitud_credito (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  operacion_id           INT NOT NULL,
  institucion_id         INT NOT NULL,
  monto                  DECIMAL(14,2) NOT NULL,
  estatus                ENUM('ENVIADA','EN_EVALUACION','APROBADA','RECHAZADA') NOT NULL DEFAULT 'ENVIADA',
  requiere_coacreditado  BOOLEAN NOT NULL DEFAULT FALSE,
  folio_externo          VARCHAR(60) NULL,         -- folio que devuelve CredixSofom o la externa
  fecha_envio            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cred_op   FOREIGN KEY (operacion_id)   REFERENCES operacion_venta(operacion_id),
  CONSTRAINT fk_cred_inst FOREIGN KEY (institucion_id) REFERENCES institucion_financiera(id)
) ENGINE=InnoDB;

-- Registro de notificaciones enviadas por ServicioNotificaciones (ERS 3.1.4)
CREATE TABLE notificacion (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NOT NULL,
  asunto      VARCHAR(150) NOT NULL,
  mensaje     VARCHAR(1000),
  canal       ENUM('CORREO','MENSAJERIA','SISTEMA') NOT NULL,
  fecha       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  leida       BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_notif_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 5. Vistas de apoyo
-- ---------------------------------------------------------------
-- Catálogo público: sin datos del dueño (restricción 2.4) y solo propiedades publicadas
CREATE VIEW v_catalogo_publico AS
SELECT p.id, p.tipo_operacion, p.tipo_inmueble, p.colonia, p.ciudad,
       p.precio, p.monto_renta, p.con_administracion, p.descripcion,
       p.fecha_publicacion, a.nombre AS asesor
FROM propiedad p JOIN asesor a ON a.id = p.asesor_id
WHERE p.estatus = 'PUBLICADA';

-- Carga de asesores para la asignación del Gerente de Plaza (ext. 3a)
CREATE VIEW v_carga_asesor AS
SELECT a.id, a.nombre, pl.ciudad AS plaza, a.carga_actual, a.carga_maxima,
       (a.carga_actual >= a.carga_maxima) AS saturado
FROM asesor a JOIN plaza pl ON pl.id = a.plaza_id;

-- Propiedades publicadas sin ofertas (RF-10; el periodo lo define Credix, ej. 60 días)
CREATE VIEW v_publicadas_sin_ofertas AS
SELECT p.id, p.ciudad, p.asesor_id, p.fecha_publicacion,
       DATEDIFF(CURRENT_DATE, p.fecha_publicacion) AS dias_publicada
FROM propiedad p
WHERE p.estatus = 'PUBLICADA'
  AND NOT EXISTS (SELECT 1 FROM oferta o WHERE o.propiedad_id = p.id);

-- Pagos de renta vencidos para alertar al Asesor y a Gerencia de Adm. de Propiedades (RF-22)
CREATE VIEW v_pagos_atrasados AS
SELECT pr.id, pr.operacion_id, pr.periodo, pr.fecha_limite, pr.monto, o.asesor_id
FROM pago_renta pr JOIN operacion o ON o.id = pr.operacion_id
WHERE pr.fecha_pago IS NULL AND pr.fecha_limite < CURRENT_DATE;
