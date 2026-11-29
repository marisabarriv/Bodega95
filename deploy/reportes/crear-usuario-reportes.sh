#!/bin/bash
# =========================================================
# Usuario de SOLO LECTURA para tableros (Looker Studio o Excel).
# Solo puede leer las vistas reporte_ventas, reporte_ventas_resumen y
# reporte_cierres: nada de usuarios, contraseñas ni otras tablas, y no
# puede cambiar nada. Guía: docs/16-tableros.md.
#
# Uso, en el servidor, desde la carpeta deploy/:
#   REPORTES_PASSWORD='una-clave-larga' ./reportes/crear-usuario-reportes.sh
# Se puede repetir: si el usuario ya existe, solo cambia la clave y los
# permisos.
# =========================================================
set -euo pipefail

: "${REPORTES_PASSWORD:?Escribe la clave en REPORTES_PASSWORD}"

if [ "${#REPORTES_PASSWORD}" -lt 16 ]; then
    echo "La clave debe tener al menos 16 caracteres." >&2
    exit 1
fi

# Nombre de la base (igual que en docker-compose.yml).
DB="$(grep -E '^DB_NAME=' .env 2>/dev/null | cut -d= -f2- || true)"
DB="${DB:-bodega95_db}"

docker compose exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
    -v pass="$REPORTES_PASSWORD" -v db="$DB" <<'SQL'
SELECT 'CREATE ROLE reportes LOGIN'
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'reportes') \gexec
ALTER ROLE reportes WITH LOGIN PASSWORD :'pass' NOSUPERUSER NOCREATEDB NOCREATEROLE
    CONNECTION LIMIT 5;
ALTER ROLE reportes SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE :"db" TO reportes;
GRANT USAGE ON SCHEMA public TO reportes;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM reportes;
GRANT SELECT ON reporte_ventas, reporte_ventas_resumen, reporte_cierres TO reportes;
SQL

echo "Listo: el usuario «reportes» solo puede leer las vistas de reporte."
