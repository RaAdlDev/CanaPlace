from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.database import SessionLocal
from app.models import Rol, User
from tests.conftest import PASSWORD


def registro(client, nombre="Ana", email="ana@example.com", password=PASSWORD):
    return client.post("/api/auth/registro", json={"nombre": nombre, "email": email, "password": password})


# ------------------------------------------------------------------ POST /api/auth/registro
def test_primer_usuario_es_super_admin_y_los_demas_usuarios(client):
    r1 = registro(client, "Ana", "ana@example.com")
    assert r1.status_code == 201
    cuerpo = r1.json()
    assert cuerpo["usuario"]["rol"] == "super_admin"
    assert cuerpo["token_type"] == "bearer" and cuerpo["access_token"]
    assert cuerpo["usuario"]["negocio_id"] is None
    assert "password" not in str(cuerpo).lower()

    r2 = registro(client, "Beto", "beto@example.com")
    assert r2.status_code == 201
    assert r2.json()["usuario"]["rol"] == "usuario"
    assert registro(client, "Cata", "cata@example.com").json()["usuario"]["rol"] == "usuario"


def test_email_se_guarda_en_minusculas_y_no_se_repite(client):
    assert registro(client, email="Ana@Example.com").json()["usuario"]["email"] == "ana@example.com"
    r = registro(client, nombre="Otra", email="ANA@example.COM")
    assert r.status_code == 409
    assert "correo" in r.json()["detail"].lower()


@pytest.mark.parametrize(
    "datos",
    [
        {"nombre": "A", "email": "a@example.com", "password": PASSWORD},  # nombre muy corto
        {"nombre": "Ana", "email": "no-es-email", "password": PASSWORD},
        {"nombre": "Ana", "email": "a@example.com", "password": "corta"},
        {"nombre": "Ana", "email": "a@example.com", "password": "ñ" * 40},  # 80 bytes > 72
        {"nombre": "Ana", "email": "a@example.com"},
        {},
    ],
)
def test_registro_valida_datos(client, datos):
    assert client.post("/api/auth/registro", json=datos).status_code == 422


def test_la_contrasena_nunca_se_guarda_en_claro(client):
    registro(client)
    with SessionLocal() as db:
        usuario = db.query(User).one()
        assert usuario.password_hash != PASSWORD
        assert usuario.password_hash.startswith("$2")


def test_la_bd_garantiza_un_solo_super_admin(client):
    registro(client)  # el primero es super_admin
    with SessionLocal() as db:
        db.add(User(nombre="Intruso", email="x@example.com", password_hash="h", rol=Rol.super_admin))
        with pytest.raises(IntegrityError):
            db.commit()


# ------------------------------------------------------------------ POST /api/auth/login
def test_login_correcto(client):
    registro(client)
    r = client.post("/api/auth/login", json={"email": "ANA@example.com", "password": PASSWORD})
    assert r.status_code == 200
    assert r.json()["usuario"]["email"] == "ana@example.com"
    assert r.json()["access_token"]


def test_login_con_password_incorrecta(client):
    registro(client)
    r = client.post("/api/auth/login", json={"email": "ana@example.com", "password": "otra-clave-1"})
    assert r.status_code == 401


def test_login_con_email_inexistente_da_el_mismo_error(client):
    registro(client)
    inexistente = client.post("/api/auth/login", json={"email": "nadie@example.com", "password": PASSWORD})
    incorrecta = client.post("/api/auth/login", json={"email": "ana@example.com", "password": "otra-clave-1"})
    assert inexistente.status_code == 401
    assert inexistente.json() == incorrecta.json()  # no revela qué correos existen


def test_login_valida_formato(client):
    assert client.post("/api/auth/login", json={"email": "mal", "password": "x"}).status_code == 422
    assert client.post("/api/auth/login", json={}).status_code == 422


# ------------------------------------------------------------------ GET /api/auth/me
def test_me_devuelve_el_usuario_autenticado(client, fab, sa, u1, tags):
    r = client.get("/api/auth/me", headers=u1.headers)
    assert r.status_code == 200
    assert r.json()["email"] == "uno@example.com" and r.json()["rol"] == "usuario"
    assert r.json()["negocio_id"] is None
    negocio = fab.negocio(u1, [tags["Comida"]])
    assert client.get("/api/auth/me", headers=u1.headers).json()["negocio_id"] == negocio["id"]


def test_me_sin_token_o_con_token_invalido_da_401(client):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer basura"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Basic abc"}).status_code == 401


def test_token_expirado_o_firmado_con_otra_clave_da_401(client, sa):
    secreto = get_settings().SECRET_KEY
    ahora = datetime.now(timezone.utc)
    expirado = jwt.encode({"sub": str(sa.id), "exp": ahora - timedelta(hours=1)}, secreto, algorithm="HS256")
    falso = jwt.encode({"sub": str(sa.id), "exp": ahora + timedelta(hours=1)}, "otra-clave" * 5, algorithm="HS256")
    sin_exp = jwt.encode({"sub": str(sa.id)}, secreto, algorithm="HS256")
    sub_raro = jwt.encode({"sub": "abc", "exp": ahora + timedelta(hours=1)}, secreto, algorithm="HS256")
    for token in (expirado, falso, sin_exp, sub_raro):
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_token_de_usuario_eliminado_deja_de_funcionar(client, sa, u1):
    assert client.get("/api/auth/me", headers=u1.headers).status_code == 200
    assert client.delete(f"/api/admin/usuarios/{u1.id}", headers=sa.headers).status_code == 204
    assert client.get("/api/auth/me", headers=u1.headers).status_code == 401


@pytest.mark.skipif(SessionLocal.kw["bind"].dialect.name != "postgresql", reason="requiere PostgreSQL real")
def test_registros_simultaneos_producen_un_solo_super_admin(monkeypatch):
    """Carrera real: varios 'primeros' usuarios a la vez. El índice único parcial deja a UNO como super_admin
    y los demás caen a `usuario` en lugar de fallar."""
    import threading
    import time

    from app.main import app
    from app.routers import auth as auth_router
    from tests.conftest import ClienteRastreado

    original = auth_router.hash_password

    def lento(password):  # alarga la ventana entre "no hay usuarios" y el INSERT para forzar la carrera
        time.sleep(0.5)
        return original(password)

    monkeypatch.setattr(auth_router, "hash_password", lento)
    respuestas = []

    def registrar(i):
        with ClienteRastreado(app) as c:
            respuestas.append(
                c.post("/api/auth/registro", json={"nombre": f"U{i}", "email": f"u{i}@example.com", "password": PASSWORD})
            )

    hilos = [threading.Thread(target=registrar, args=(i,)) for i in range(5)]
    [h.start() for h in hilos]
    [h.join() for h in hilos]

    assert [r.status_code for r in respuestas] == [201] * 5
    roles = sorted(r.json()["usuario"]["rol"] for r in respuestas)
    assert roles == ["super_admin", "usuario", "usuario", "usuario", "usuario"]
