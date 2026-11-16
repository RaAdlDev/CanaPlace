"""Fixtures de prueba.

Por defecto usa SQLite en memoria. Con TEST_DATABASE_URL=postgresql+psycopg://... corre
contra PostgreSQL (ver scripts/pytest_con_postgres.py).
"""
import os
import re
import shutil
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

import pytest

# --- El entorno debe fijarse ANTES de importar la app (la configuración se lee al importar).
_TMP = tempfile.mkdtemp(prefix="canaplace-tests-")
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "sqlite://")
os.environ["SECRET_KEY"] = "clave-de-pruebas-" + "x" * 32
os.environ["MEDIA_DIR"] = os.path.join(_TMP, "media")
os.environ["BCRYPT_ROUNDS"] = "4"  # hashes rápidos en tests
os.environ["PUBLIC_BASE_URL"] = "https://canaplace.com"

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from tests.utils import payload_negocio  # noqa: E402

MEDIA = Path(os.environ["MEDIA_DIR"])
PASSWORD = "clave-segura-1"

# ---------------------------------------------------------------- cobertura de endpoints
_peticiones: list[tuple[str, str, int]] = []


class ClienteRastreado(TestClient):
    """TestClient que registra (método, ruta, status) para verificar la cobertura de endpoints."""

    def request(self, method, url, *args, **kwargs):
        respuesta = super().request(method, url, *args, **kwargs)
        _peticiones.append((method.upper(), urlsplit(str(url)).path, respuesta.status_code))
        return respuesta


def _plantillas() -> list[tuple[str, str, re.Pattern]]:
    plantillas = []
    for ruta, operaciones in app.openapi()["paths"].items():
        patron = re.compile(re.sub(r"\{[^/]+\}", r"[^/]+", ruta) + "$")
        for metodo in operaciones:
            plantillas.append((metodo.upper(), ruta, patron))
    return plantillas


def _resumen_cobertura():
    """{(método, plantilla): [exitosas, con_error]} y lista de endpoints sin petición exitosa."""
    plantillas = _plantillas()
    conteo = {(m, r): [0, 0] for m, r, _ in plantillas}
    for metodo, ruta, status in _peticiones:
        candidatas = [(r, p) for m, r, p in plantillas if m == metodo and p.match(ruta)]
        if not candidatas:
            continue
        # la plantilla más específica gana (/posts/me antes que /posts/{id})
        plantilla = min(candidatas, key=lambda c: c[0].count("{"))[0]
        conteo[(metodo, plantilla)][0 if status < 400 else 1] += 1
    sin_cubrir = [k for k, (ok, _) in conteo.items() if ok == 0]
    return conteo, sin_cubrir


def pytest_addoption(parser):
    parser.addoption(
        "--exigir-cobertura-endpoints",
        action="store_true",
        help="Falla si algún endpoint del OpenAPI no recibió al menos una petición exitosa",
    )


def pytest_terminal_summary(terminalreporter):
    if not _peticiones:
        return
    conteo, sin_cubrir = _resumen_cobertura()
    escribir = terminalreporter.write_line
    terminalreporter.section("Cobertura de endpoints")
    for (metodo, ruta), (ok, error) in sorted(conteo.items(), key=lambda kv: kv[0][1]):
        marca = "OK " if ok else "FALTA"
        escribir(f"[{marca}] {metodo:<6} {ruta:<48} exitosas={ok:<3} con_error={error}")
    escribir(f"\n{len(conteo) - len(sin_cubrir)}/{len(conteo)} endpoints con al menos una petición exitosa")


def pytest_sessionfinish(session, exitstatus):
    if session.config.getoption("--exigir-cobertura-endpoints") and _peticiones:
        _, sin_cubrir = _resumen_cobertura()
        if sin_cubrir and session.exitstatus == 0:
            session.exitstatus = 1


# ---------------------------------------------------------------- base de datos y archivos
@pytest.fixture(scope="session", autouse=True)
def _esquema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)
    shutil.rmtree(_TMP, ignore_errors=True)


@pytest.fixture(autouse=True)
def _limpiar():
    with engine.begin() as conn:
        if engine.dialect.name == "postgresql":
            tablas = ", ".join(f'"{t.name}"' for t in Base.metadata.sorted_tables)
            conn.execute(text(f"TRUNCATE {tablas} RESTART IDENTITY CASCADE"))
        else:
            for tabla in reversed(Base.metadata.sorted_tables):
                conn.execute(tabla.delete())
    for hijo in MEDIA.glob("*"):
        shutil.rmtree(hijo, ignore_errors=True)
    yield


@pytest.fixture
def settings():
    return get_settings()


@pytest.fixture
def client():
    with ClienteRastreado(app) as c:
        yield c


# ---------------------------------------------------------------- fábrica de datos
class Cuenta:
    def __init__(self, id, email, token, rol):
        self.id, self.email, self.token, self.rol = id, email, token, rol
        self.headers = {"Authorization": f"Bearer {token}"}


class Fabrica:
    def __init__(self, client):
        self.client = client
        self._n = 0

    def registrar(self, nombre="Usuario", email=None) -> Cuenta:
        self._n += 1
        email = email or f"usuario{self._n}@example.com"
        r = self.client.post("/api/auth/registro", json={"nombre": nombre, "email": email, "password": PASSWORD})
        assert r.status_code == 201, r.text
        d = r.json()
        return Cuenta(d["usuario"]["id"], email, d["access_token"], d["usuario"]["rol"])

    def tag(self, admin, nombre, icono=None) -> dict:
        r = self.client.post("/api/admin/tags", json={"nombre": nombre, "icono": icono}, headers=admin.headers)
        assert r.status_code == 201, r.text
        return r.json()

    def negocio(self, cuenta, tag_ids, **cambios) -> dict:
        r = self.client.post("/api/posts/", json=payload_negocio(tag_ids, **cambios), headers=cuenta.headers)
        assert r.status_code == 201, r.text
        return r.json()

    def verificar(self, admin, negocio_id, valor=True) -> dict:
        r = self.client.patch(
            f"/api/admin/negocios/{negocio_id}/verificacion", json={"verificado": valor}, headers=admin.headers
        )
        assert r.status_code == 200, r.text
        return r.json()

    def resena(self, cuenta, negocio_id, estrellas, comentario=None) -> dict:
        r = self.client.post(
            f"/api/posts/{negocio_id}/resenas",
            json={"estrellas": estrellas, "comentario": comentario},
            headers=cuenta.headers,
        )
        assert r.status_code == 201, r.text
        return r.json()


@pytest.fixture
def fab(client):
    return Fabrica(client)


@pytest.fixture
def sa(fab) -> Cuenta:
    """Super admin: SIEMPRE el primer usuario registrado."""
    cuenta = fab.registrar("Super Admin", "superadmin@example.com")
    assert cuenta.rol == "super_admin"
    return cuenta


@pytest.fixture
def admin(fab, sa, client) -> Cuenta:
    cuenta = fab.registrar("Admin", "admin@example.com")
    r = client.patch(f"/api/super-admin/usuarios/{cuenta.id}/rol", json={"rol": "admin"}, headers=sa.headers)
    assert r.status_code == 200, r.text
    cuenta.rol = "admin"
    return cuenta


@pytest.fixture
def u1(fab, sa):
    return fab.registrar("Usuario Uno", "uno@example.com")


@pytest.fixture
def u2(fab, sa):
    return fab.registrar("Usuario Dos", "dos@example.com")


@pytest.fixture
def u3(fab, sa):
    return fab.registrar("Usuario Tres", "tres@example.com")


@pytest.fixture
def tags(fab, sa) -> dict:
    """Etiquetas creadas por el admin. Devuelve {nombre: id}."""
    nombres = {
        "Mecánica": "🔧",
        "Comida": "🍽️",
        "Hecho a mano": "🧶",
        "Perfumería": "🌸",
        "Servicios": "🛠️",
        "Tareas": "📚",
    }
    return {n: fab.tag(sa, n, icono)["id"] for n, icono in nombres.items()}


@pytest.fixture
def catalogo(fab, sa, tags, client):
    """Cinco negocios con zonas, tags, precios, verificaciones y reseñas variadas."""
    due = [fab.registrar(f"Dueño {i}", f"dueno{i}@example.com") for i in range(1, 6)]
    n1 = fab.negocio(
        due[0], [tags["Mecánica"], tags["Servicios"]],
        nombre_negocio="Taller Don Pepe",
        precios=[
            {"descripcion": "Afinación", "monto": 850, "es_principal": True},
            {"descripcion": "Cambio de frenos", "monto": 600},
        ],
    )
    n2 = fab.negocio(
        due[1], [tags["Comida"]],
        nombre_negocio="Tacos El Güero",
        descripcion="Los mejores tacos de la colonia, con salsas caseras.",
        precios=[{"descripcion": "Taco de pastor", "monto": 15}, {"descripcion": "Orden de 5 tacos", "monto": 70}],
    )
    n3 = fab.negocio(
        due[2], [tags["Hecho a mano"]],
        nombre_negocio="Artesanías Lupita", municipio="Fresnillo",
        descripcion="Bordados, tejidos y artesanías hechas por encargo.",
    )
    n4 = fab.negocio(
        due[3], [tags["Perfumería"], tags["Hecho a mano"]],
        nombre_negocio="Perfumería Aroma",
        descripcion="Fragancias, cremas y jabones artesanales de calidad.",
        precios=[{"descripcion": "Perfume 100ml", "monto": 320.5}],
    )
    n5 = fab.negocio(
        due[4], [tags["Mecánica"]],
        nombre_negocio="Mecánica Rápida del Norte", municipio="Durango", estado="Durango",
        descripcion="Servicio mecánico express para todo tipo de vehículos.",
    )
    fab.verificar(sa, n1["id"])
    fab.verificar(sa, n5["id"])
    # promedios: n1 = 4.5, n2 = 3.0, n3 = 5.0, n4 y n5 sin reseñas
    fab.resena(due[1], n1["id"], 5)
    fab.resena(due[2], n1["id"], 4)
    fab.resena(due[0], n2["id"], 3)
    fab.resena(due[0], n3["id"], 5)
    return {"duenos": due, "n1": n1, "n2": n2, "n3": n3, "n4": n4, "n5": n5}
