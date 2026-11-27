#!/usr/bin/env bash
# PRUEBA DE RESTAURACIÓN: hace un respaldo, lo restaura en una base temporal y compara tabla por tabla con la
# original. Un respaldo que nunca se probó no es un respaldo. Conviene correrlo después de cada cambio importante.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
PEDIDA="${DB_NAME:-}"
[ -f "$AQUI/.env" ] && set -a && . "$AQUI/.env" && set +a
DB_NAME="${PEDIDA:-${DB_NAME:-sagi}}"
CONTENEDOR="${CONTENEDOR:-sagi_mariadb}"
if [ -z "${MARIADB:-}" ]; then MARIADB="docker exec -i $CONTENEDOR mariadb -uroot -p${DB_ROOT_PASSWORD:?Falta DB_ROOT_PASSWORD}"; fi
export MARIADB
TMP="${DB_NAME}_verif_$$"
TMPDIR="$(mktemp -d)"
trap 'echo "DROP DATABASE IF EXISTS \`$TMP\`;" | $MARIADB; rm -rf "$TMPDIR"' EXIT

RESPALDOS_DIR="$TMPDIR" "$AQUI/respaldo.sh" | sed 's/^/  /'
SQL="$(ls "$TMPDIR"/sagi_*.sql.gz | head -1)"
"$AQUI/restaurar.sh" "$SQL" "$TMP" | sed 's/^/  /'

q() { echo "$1" | $MARIADB -N -B; }
# Se compara, por tabla, el número de filas y una huella del CONTENIDO real (independiente del orden).
# No se usa CHECKSUM TABLE: da resultados distintos en tablas con columnas generadas aunque los datos sean iguales.
huella() { # $1 = base, $2 = tabla
  cols="$(q "SELECT GROUP_CONCAT(CONCAT('IFNULL(CAST(\`',column_name,'\` AS CHAR),\'∅\')') ORDER BY ordinal_position SEPARATOR ',') FROM information_schema.columns WHERE table_schema='$1' AND table_name='$2' AND extra NOT LIKE '%GENERATED%';")"
  q "SET SESSION group_concat_max_len=1000000000; SELECT IFNULL(MD5(GROUP_CONCAT(h ORDER BY h SEPARATOR '')),'vacia') FROM (SELECT MD5(CONCAT_WS('|',$cols)) AS h FROM \`$1\`.\`$2\`) x;"
}
tablas="$(q "SELECT table_name FROM information_schema.tables WHERE table_schema='$DB_NAME' AND table_type='BASE TABLE' ORDER BY 1;")"
malas=0; total=0; filas=0
for t in $tablas; do
  a="$(q "SELECT COUNT(*) FROM \`$DB_NAME\`.\`$t\`;")"; b="$(q "SELECT COUNT(*) FROM \`$TMP\`.\`$t\`;")"
  ha="$(huella "$DB_NAME" "$t")"; hb="$(huella "$TMP" "$t")"
  total=$((total+1)); filas=$((filas+a))
  if [ "$a" != "$b" ] || [ "$ha" != "$hb" ]; then echo "  ✘ $t: original $a filas ($ha) vs restaurada $b ($hb)"; malas=$((malas+1)); fi
done
vistas_a="$(q "SELECT COUNT(*) FROM information_schema.views WHERE table_schema='$DB_NAME';")"; vistas_b="$(q "SELECT COUNT(*) FROM information_schema.views WHERE table_schema='$TMP';")"
[ "$vistas_a" = "$vistas_b" ] || { echo "  ✘ vistas: $vistas_a vs $vistas_b"; malas=$((malas+1)); }
if [ "$malas" -eq 0 ]; then echo "✔ Restauración verificada: $total tablas y $vistas_a vistas idénticas ($filas filas)."; else echo "✘ $malas diferencia(s)." >&2; exit 1; fi
