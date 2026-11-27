#!/usr/bin/env bash
# Restaura un respaldo de SAGI.
#
#   ./restaurar.sh ARCHIVO.sql.gz [BASE_DESTINO] [--forzar]
#
# Por seguridad NO sobrescribe una base que ya tiene tablas: restaura en una base NUEVA (para verificar o
# para migrar de servidor) o exige --forzar. Variables: MARIADB (igual que en migrar.sh).
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
[ -f "$AQUI/.env" ] && set -a && . "$AQUI/.env" && set +a
ARCHIVO="${1:?Indica el archivo .sql.gz a restaurar}"
DESTINO="${2:-${DB_NAME:-sagi}}"
FORZAR="${3:-}"
CONTENEDOR="${CONTENEDOR:-sagi_mariadb}"
if [ -z "${MARIADB:-}" ]; then
  [ -n "${DB_ROOT_PASSWORD:-}" ] || { echo "Falta MARIADB o DB_ROOT_PASSWORD (db/.env)." >&2; exit 2; }
  MARIADB="docker exec -i $CONTENEDOR mariadb -uroot -p$DB_ROOT_PASSWORD"
fi
[ -f "$ARCHIVO" ] || { echo "No existe $ARCHIVO" >&2; exit 2; }
if [ -f "$ARCHIVO.sha256" ]; then
  esperada="$(cut -d' ' -f1 "$ARCHIVO.sha256")"
  real="$( (command -v sha256sum >/dev/null && sha256sum "$ARCHIVO" || shasum -a 256 "$ARCHIVO") | cut -d' ' -f1)"
  [ "$esperada" = "$real" ] || { echo "✘ La suma de control no coincide: el respaldo está dañado o fue modificado." >&2; exit 1; }
  echo "✔ Suma de control correcta"
fi
gzip -t "$ARCHIVO"
tablas="$(echo "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DESTINO';" | $MARIADB -N -B)"
if [ "$tablas" != "0" ] && [ "$FORZAR" != "--forzar" ]; then
  echo "✘ La base «${DESTINO}» ya tiene $tablas tablas. Restaura en una base nueva o repite con --forzar (borra lo actual)." >&2; exit 1
fi
echo "DROP DATABASE IF EXISTS \`$DESTINO\`; CREATE DATABASE \`$DESTINO\` CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci;" | $MARIADB
{ echo "SET FOREIGN_KEY_CHECKS=0;"; gzip -dc "$ARCHIVO"; echo "SET FOREIGN_KEY_CHECKS=1;"; } | $MARIADB "$DESTINO"
echo "✔ Restaurado en «${DESTINO}»"
