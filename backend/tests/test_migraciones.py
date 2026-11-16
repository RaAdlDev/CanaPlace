"""Las migraciones de Alembic deben producir exactamente el esquema de los modelos."""
from pathlib import Path

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import inspect

from app.database import Base, make_engine

RAIZ = Path(__file__).resolve().parent.parent


def test_migraciones_coinciden_con_los_modelos_y_son_reversibles(tmp_path):
    url = f"sqlite:///{tmp_path / 'migracion.db'}"
    cfg = Config(str(RAIZ / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", url)

    command.upgrade(cfg, "head")
    engine = make_engine(url)
    tablas = set(inspect(engine).get_table_names())
    assert set(Base.metadata.tables) <= tablas

    with engine.connect() as conexion:
        diferencias = compare_metadata(MigrationContext.configure(conexion), Base.metadata)
    assert diferencias == [], f"Los modelos cambiaron sin migración: {diferencias}"

    command.downgrade(cfg, "base")
    assert set(inspect(make_engine(url)).get_table_names()) <= {"alembic_version"}
    engine.dispose()
