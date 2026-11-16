"""Entorno de Alembic: usa DATABASE_URL de la configuración de la app y los modelos como metadata."""
from alembic import context
from sqlalchemy import pool

from app import models  # noqa: F401  (registra todas las tablas en Base.metadata)
from app.config import get_settings
from app.database import Base, make_engine

config = context.config
target_metadata = Base.metadata
# Se puede fijar por código (tests); si no, se usa DATABASE_URL.
URL = config.get_main_option("sqlalchemy.url") or get_settings().DATABASE_URL


def run_migrations_offline() -> None:
    context.configure(url=URL, target_metadata=target_metadata, literal_binds=True, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = make_engine(URL)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, compare_type=True)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
