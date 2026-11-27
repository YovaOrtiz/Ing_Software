-- Migración 002 (Fase 1): borrador de registro y marca de escalamiento. No modifica sagi_bd.sql.
USE sagi;

-- CU-01/02 ext. 1a/1b: el avance del registro se guarda y se recuerda a las 24 h
CREATE TABLE borrador_propiedad (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id            INT NOT NULL UNIQUE,
  datos                 LONGTEXT NOT NULL,           -- JSON del formulario
  actualizado           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  recordatorio_enviado  BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_bp_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ext. 3b: si el Gerente no asigna en 24 h se escala a Gerencia Comercial (una sola vez)
ALTER TABLE propiedad ADD COLUMN escalada_en DATETIME NULL;
