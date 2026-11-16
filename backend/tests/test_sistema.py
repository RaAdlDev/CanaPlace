import pytest

from app.services.texto import clave_zona, normalizar, parsear_zona


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_openapi_y_docs_disponibles(client):
    assert client.get("/openapi.json").status_code == 200
    assert client.get("/docs").status_code == 200


def test_cors_permite_el_origen_del_frontend(client):
    r = client.options(
        "/api/home/",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"
    r = client.options(
        "/api/home/",
        headers={"Origin": "https://sitio-malicioso.com", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in r.headers


def test_media_no_permite_salir_del_directorio(client):
    assert client.get("/media/../../etc/passwd").status_code in (400, 404)
    assert client.get("/media/%2e%2e/%2e%2e/etc/passwd").status_code in (400, 404)


@pytest.mark.parametrize(
    "texto, esperado",
    [("Mecánica", "mecanica"), ("  Güero   TACOS ", "guero tacos"), ("Cós", "cos"), ("MAÑANA", "manana"), ("", "")],
)
def test_normalizar(texto, esperado):
    assert normalizar(texto) == esperado


def test_clave_y_parseo_de_zona():
    assert clave_zona("Sombrerete ", "ZACATECAS") == "sombrerete|zacatecas"
    assert parsear_zona("Villa de Cos, Zacatecas") == ("Villa de Cos", "Zacatecas")
    assert parsear_zona("A, B, Zacatecas") == ("A, B", "Zacatecas")  # la coma final separa el estado
    for malo in ("", "solo", ",", "a,", ",b"):
        with pytest.raises(ValueError):
            parsear_zona(malo)


def test_los_tests_usan_el_motor_de_base_de_datos_esperado():
    import os

    from app.database import engine

    esperado = "postgresql" if os.environ.get("TEST_DATABASE_URL", "").startswith("postgresql") else "sqlite"
    assert engine.dialect.name == esperado
