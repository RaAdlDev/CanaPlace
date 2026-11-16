from tests.utils import payload_negocio


def test_sin_negocios_no_hay_zonas(client):
    assert client.get("/api/zonas/").json() == []


def test_listar_zonas_con_conteo_ordenadas_por_estado_y_municipio(client, catalogo):
    r = client.get("/api/zonas/")
    assert r.status_code == 200
    assert r.json() == [
        {"zona": "Durango, Durango", "municipio": "Durango", "estado": "Durango", "total_negocios": 1},
        {"zona": "Fresnillo, Zacatecas", "municipio": "Fresnillo", "estado": "Zacatecas", "total_negocios": 1},
        {"zona": "Sombrerete, Zacatecas", "municipio": "Sombrerete", "estado": "Zacatecas", "total_negocios": 3},
    ]


def test_variantes_de_escritura_cuentan_como_la_misma_zona(client, fab, tags, catalogo):
    extra = fab.registrar("Extra", "extra@example.com")
    client.post(
        "/api/posts/",
        json=payload_negocio([tags["Tareas"]], municipio="  SOMBRERETE ", estado="zacatecas"),
        headers=extra.headers,
    )
    zonas = {z["zona"].lower(): z["total_negocios"] for z in client.get("/api/zonas/").json()}
    assert sum(1 for z in zonas if z.startswith("sombrerete")) == 1  # no se duplica en el selector
    assert next(v for k, v in zonas.items() if k.startswith("sombrerete")) == 4
    # y el filtro también las trata igual
    assert client.get("/api/explore/", params={"zona": "Sombrerete, Zacatecas"}).json()["total"] == 4


def test_zona_con_acentos_se_encuentra_sin_ellos(client, fab, tags, sa):
    dueno = fab.registrar("Dueño", "d@example.com")
    client.post(
        "/api/posts/",
        json=payload_negocio([tags["Tareas"]], municipio="Villa de Cós", estado="Zacatecas"),
        headers=dueno.headers,
    )
    assert client.get("/api/explore/", params={"zona": "villa de cos, zacatecas"}).json()["total"] == 1
