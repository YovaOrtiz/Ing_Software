#!/usr/bin/env bash
# Ejecutor de migraciones de SAGI. Reemplaza el uso directo de sagi_bd.sql (que hace DROP DATABASE).
#
#   ./migrar.sh                      aplica lo que falte (instalación nueva: base + migraciones)
#   ./migrar.sh --estado             muestra qué está aplicado y qué falta
#   ./migrar.sh --marcar-aplicadas   registra todo como aplicado SIN ejecutarlo (para una base que ya se migró a mano)
#
# Conexión (en este orden):
#   1) MARIADB="mariadb -h HOST -u USUARIO -pCLAVE"   cualquier cliente que lea SQL por entrada estándar
#   2) por defecto: el contenedor de Docker (sagi_mariadb) con DB_ROOT_PASSWORD de db/.env
# Base de datos: DB_NAME (por defecto la de db/.env, o «sagi»).
# Requiere un usuario con permisos de DDL (CREATE/ALTER): NO el usuario de la aplicación (que solo tiene DML).
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
PEDIDA="${DB_NAME:-}"   # lo que se pase por línea de comandos manda sobre db/.env
[ -f "$AQUI/.env" ] && set -a && . "$AQUI/.env" && set +a
DB_NAME="${PEDIDA:-${DB_NAME:-sagi}}"
CONTENEDOR="${CONTENEDOR:-sagi_mariadb}"

if [ -z "${MARIADB:-}" ]; then
  [ -n "${DB_ROOT_PASSWORD:-}" ] || { echo "Falta MARIADB o DB_ROOT_PASSWORD (db/.env)." >&2; exit 2; }
  MARIADB="docker exec -i $CONTENEDOR mariadb -uroot -p$DB_ROOT_PASSWORD"
fi
sql()  { $MARIADB "$@"; }                       # lee SQL por stdin
q()    { echo "$1" | $MARIADB -N -B 2>/dev/null; } # consulta que devuelve filas sin formato
suma() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
# Los scripts traen «USE sagi;» y «CREATE DATABASE sagi»: se ajustan al nombre real (DB_NAME).
adaptar() { sed -E "s/^USE +sagi;/USE \`$DB_NAME\`;/; s/^CREATE DATABASE +sagi /CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` /; /^DROP DATABASE/d" "$1"; }

MODO="${1:-aplicar}"
sql <<<"CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci;" 
sql <<<"CREATE TABLE IF NOT EXISTS \`$DB_NAME\`.schema_migraciones (
  version VARCHAR(80) PRIMARY KEY, checksum CHAR(64) NOT NULL, aplicada_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;"

archivos=("$AQUI/sagi_bd.sql")
for f in "$AQUI"/migraciones/[0-9]*.sql; do archivos+=("$f"); done

aplicada() { [ "$(q "SELECT COUNT(*) FROM \`$DB_NAME\`.schema_migraciones WHERE version='$1';")" = "1" ]; }
registrar() { sql <<<"INSERT INTO \`$DB_NAME\`.schema_migraciones (version, checksum) VALUES ('$1', '$2');"; }
nombre() { basename "$1"; }

pendientes=0
for f in "${archivos[@]}"; do
  v="$(nombre "$f")"; s="$(suma "$f")"
  if aplicada "$v"; then
    previo="$(q "SELECT checksum FROM \`$DB_NAME\`.schema_migraciones WHERE version='$v';")"
    if [ "$previo" != "$s" ]; then
      echo "✘ $v se modificó DESPUÉS de aplicarse (suma distinta). Una migración aplicada no se edita: crea una nueva." >&2; exit 1
    fi
    [ "$MODO" = "--estado" ] && echo "  aplicada   $v"
    continue
  fi
  pendientes=$((pendientes+1))
  case "$MODO" in
    --estado) echo "  PENDIENTE  $v" ;;
    --marcar-aplicadas) registrar "$v" "$s"; echo "  marcada    $v" ;;
    *)
      # La base inicial solo se carga en una instalación nueva; en una con datos se registra sin tocarla.
      if [ "$v" = "sagi_bd.sql" ] && [ "$(q "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME' AND table_name='usuario';")" != "0" ]; then
        registrar "$v" "$s"; echo "  base ya existente, registrada: $v"; continue
      fi
      echo "→ aplicando $v"
      adaptar "$f" | sql
      registrar "$v" "$s" ;;
  esac
done
[ "$MODO" = "--estado" ] && exit 0
[ "$pendientes" -eq 0 ] && echo "Nada pendiente: la base «${DB_NAME}» está al día." || echo "Listo: $pendientes migración(es) procesada(s) en «${DB_NAME}»."
