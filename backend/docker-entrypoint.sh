#!/bin/sh
# Aplica las migraciones pendientes y luego arranca el comando del contenedor.
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
    echo "[canaplace] Aplicando migraciones de base de datos..."
    alembic upgrade head
fi

exec "$@"
