#!/usr/bin/env bash
# Crea (o actualiza) el usuario con el que corre la APLICACIÓN, con permisos mínimos: solo leer y escribir
# datos (SELECT, INSERT, UPDATE, DELETE). No puede crear, alterar ni borrar tablas, ni ver otras bases.
# Las migraciones se corren con otro usuario (migrar.sh), nunca con este.
#
#   APP_DB_USER=sagi_app APP_DB_PASSWORD='...' ./crear-usuario-app.sh
# Variables: MARIADB (igual que en migrar.sh), DB_NAME, APP_DB_HOST (por defecto '%').
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
PEDIDA="${DB_NAME:-}"
[ -f "$AQUI/.env" ] && set -a && . "$AQUI/.env" && set +a
DB_NAME="${PEDIDA:-${DB_NAME:-sagi}}"
USUARIO="${APP_DB_USER:?Indica APP_DB_USER}"
CLAVE="${APP_DB_PASSWORD:?Indica APP_DB_PASSWORD}"
HOST="${APP_DB_HOST:-%}"
CONTENEDOR="${CONTENEDOR:-sagi_mariadb}"
if [ -z "${MARIADB:-}" ]; then MARIADB="docker exec -i $CONTENEDOR mariadb -uroot -p${DB_ROOT_PASSWORD:?Falta DB_ROOT_PASSWORD}"; fi
[ "${#CLAVE}" -ge 16 ] || { echo "La contraseña debe tener al menos 16 caracteres." >&2; exit 2; }
case "$CLAVE" in *\'*|*\\*) echo "La contraseña no puede contener ' ni \\ (por seguridad del script)." >&2; exit 2;; esac
$MARIADB <<SQL
CREATE USER IF NOT EXISTS '$USUARIO'@'$HOST' IDENTIFIED BY '$CLAVE';
ALTER USER '$USUARIO'@'$HOST' IDENTIFIED BY '$CLAVE';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM '$USUARIO'@'$HOST';
GRANT SELECT, INSERT, UPDATE, DELETE ON \`$DB_NAME\`.* TO '$USUARIO'@'$HOST';
FLUSH PRIVILEGES;
SQL
echo "✔ Usuario «${USUARIO}» con permisos mínimos (SELECT, INSERT, UPDATE, DELETE) sobre «${DB_NAME}»."
echo "  DATABASE_URL=mysql://$USUARIO:<CLAVE>@HOST:3306/$DB_NAME"
