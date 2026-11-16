"""Corre la suite de tests contra un PostgreSQL real y desechable (paquete `pgserver`).

Uso:  python scripts/pytest_con_postgres.py [argumentos de pytest]
No requiere Docker ni un Postgres instalado: levanta uno temporal y lo elimina al terminar.
"""
import os
import subprocess
import sys
import tempfile

import pgserver


def main() -> int:
    carpeta = tempfile.mkdtemp(prefix="canaplace-pg-")
    servidor = pgserver.get_server(carpeta, cleanup_mode="delete")
    url = servidor.get_uri().replace("postgresql://", "postgresql+psycopg://", 1)
    entorno = {**os.environ, "TEST_DATABASE_URL": url}
    print(f"Usando PostgreSQL temporal: {servidor.psql('select version();').split(chr(10))[2].strip()}")
    return subprocess.call([sys.executable, "-m", "pytest", *sys.argv[1:]], env=entorno)


if __name__ == "__main__":
    sys.exit(main())
