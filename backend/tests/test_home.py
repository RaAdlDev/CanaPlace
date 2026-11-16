import pytest


def test_inicio_vacio(client):
    r = client.get("/api/home/")
    assert r.status_code == 200
    assert r.json() == {"destacados": [], "mejor_calificados": [], "ultimos_verificados": []}


def test_inicio_con_datos(client, catalogo):
    r = client.get("/api/home/")
    assert r.status_code == 200
    cuerpo = r.json()
    nombres = lambda clave: [n["nombre_negocio"] for n in cuerpo[clave]]  # noqa: E731

    # destacados = verificados, mejor calificados primero (Taller 4.5, luego Mecánica del Norte sin reseñas)
    assert nombres("destacados") == ["Taller Don Pepe", "Mecánica Rápida del Norte"]
    assert all(n["verificado"] for n in cuerpo["destacados"])
    # mejor calificados: promedio 4-5 estrellas (con reseñas), de mayor a menor; Tacos (3.0) queda fuera
    assert nombres("mejor_calificados") == ["Artesanías Lupita", "Taller Don Pepe"]
    assert all(n["promedio_estrellas"] >= 4 for n in cuerpo["mejor_calificados"])
    # últimos publicados con insignia: el más reciente primero; los no verificados no aparecen
    assert nombres("ultimos_verificados") == ["Mecánica Rápida del Norte", "Taller Don Pepe"]


def test_inicio_reacciona_a_quitar_la_insignia(client, fab, catalogo, sa):
    fab.verificar(sa, catalogo["n1"]["id"], False)
    cuerpo = client.get("/api/home/").json()
    assert [n["nombre_negocio"] for n in cuerpo["destacados"]] == ["Mecánica Rápida del Norte"]
    assert "Taller Don Pepe" in [n["nombre_negocio"] for n in cuerpo["mejor_calificados"]]  # sigue por calificación


def test_inicio_respeta_limit(client, catalogo):
    cuerpo = client.get("/api/home/", params={"limit": 1}).json()
    assert all(len(v) == 1 for v in cuerpo.values())


@pytest.mark.parametrize("limit", [0, 21, "x"])
def test_inicio_limit_invalido(client, limit):
    assert client.get("/api/home/", params={"limit": limit}).status_code == 422
