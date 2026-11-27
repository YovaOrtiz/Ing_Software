#!/usr/bin/env bash
# Respaldo de la base de datos de SAGI (y de los archivos subidos).
#
#   ./respaldo.sh                 respaldo completo en ./respaldos/ (o RESPALDOS_DIR)
# Variables:
#   MARIADB_DUMP   comando de volcado, p. ej. "mariadb-dump -h HOST -u USUARIO -pCLAVE"
#                  (por defecto: el contenedor de Docker con las claves de db/.env)
#   UPLOADS_DIR    carpeta de archivos subidos (por defecto ../backend/uploads)
#   RETENER_DIAS   cuántos días conservar (por defecto 14)
# Programarlo a diario, por ejemplo con cron:  15 2 * * *  /ruta/a/db/respaldo.sh
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
PEDIDA="${DB_NAME:-}"
[ -f "$AQUI/.env" ] && set -a && . "$AQUI/.env" && set +a
DB_NAME="${PEDIDA:-${DB_NAME:-sagi}}"
CONTENEDOR="${CONTENEDOR:-sagi_mariadb}"
DESTINO="${RESPALDOS_DIR:-$AQUI/respaldos}"
UPLOADS="${UPLOADS_DIR:-$AQUI/../backend/uploads}"
RETENER="${RETENER_DIAS:-14}"

if [ -z "${MARIADB_DUMP:-}" ]; then
  [ -n "${DB_ROOT_PASSWORD:-}" ] || { echo "Falta MARIADB_DUMP o DB_ROOT_PASSWORD (db/.env)." >&2; exit 2; }
  MARIADB_DUMP="docker exec -i $CONTENEDOR mariadb-dump -uroot -p$DB_ROOT_PASSWORD"
fi
suma() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi; }

umask 077                                   # los respaldos contienen datos personales: solo el dueño los lee
mkdir -p "$DESTINO"
SELLO="$(date +%Y%m%d_%H%M%S)"
SQL="$DESTINO/sagi_${SELLO}.sql.gz"

# --single-transaction: copia consistente sin bloquear la aplicación (InnoDB).
$MARIADB_DUMP --single-transaction --quick --routines --triggers --events --hex-blob --default-character-set=utf8mb4 "$DB_NAME" | gzip -9 > "$SQL"
gzip -t "$SQL"                              # el archivo comprimido debe estar íntegro
[ "$(gzip -dc "$SQL" | grep -c '^CREATE TABLE')" -gt 0 ] || { echo "✘ El respaldo no contiene tablas." >&2; rm -f "$SQL"; exit 1; }
( cd "$DESTINO" && suma "$(basename "$SQL")" > "$(basename "$SQL").sha256" )
echo "✔ Base de datos: $SQL ($(du -h "$SQL" | cut -f1))"

if [ -d "$UPLOADS" ] && [ -n "$(ls -A "$UPLOADS" 2>/dev/null)" ]; then
  TAR="$DESTINO/uploads_${SELLO}.tar.gz"
  tar -czf "$TAR" -C "$UPLOADS" .
  ( cd "$DESTINO" && suma "$(basename "$TAR")" > "$(basename "$TAR").sha256" )
  echo "✔ Archivos subidos: $TAR ($(du -h "$TAR" | cut -f1))"
else
  echo "• Sin archivos subidos que respaldar en $UPLOADS"
fi

# Retención: se borran los respaldos con más de RETENER días.
find "$DESTINO" -maxdepth 1 -type f \( -name 'sagi_*.sql.gz*' -o -name 'uploads_*.tar.gz*' \) -mtime +"$RETENER" -delete
echo "Respaldos conservados: $(ls "$DESTINO"/sagi_*.sql.gz 2>/dev/null | wc -l | tr -d ' ') (retención: $RETENER días)"
