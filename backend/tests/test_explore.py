import pytest


def explorar(client, **params):
    r = client.get("/api/explore/", params=params)
    assert r.status_code == 200, r.text
    return r.json()


def nombres(cuerpo):
    return [n["nombre_negocio"] for n in cuerpo["items"]]


def test_sin_negocios_devuelve_pagina_vacia(client):
    assert explorar(client) == {"items": [], "total": 0, "page": 1, "limit": 12, "pages": 0}


def test_sin_filtros_devuelve_todo_mas_recientes_primero(client, catalogo):
    cuerpo = explorar(client)
    assert cuerpo["total"] == 5 and cuerpo["pages"] == 1
    assert nombres(cuerpo) == [
        "Mecánica Rápida del Norte", "Perfumería Aroma", "Artesanías Lupita", "Tacos El Güero", "Taller Don Pepe",
    ]


def test_forma_de_la_tarjeta(client, catalogo):
    card = next(n for n in explorar(client)["items"] if n["nombre_negocio"] == "Taller Don Pepe")
    assert set(card) == {
        "id", "nombre_negocio", "imagen_url", "miniatura_url", "verificado", "tags", "direccion", "municipio",
        "estado", "zona", "telefono", "whatsapp", "promedio_estrellas", "total_resenas", "precio",
    }
    assert card["verificado"] is True and card["zona"] == "Sombrerete, Zacatecas"
    assert card["promedio_estrellas"] == 4.5 and card["total_resenas"] == 2
    assert {t["nombre"] for t in card["tags"]} == {"Mecánica", "Servicios"}
    assert card["tags"][0]["icono"]


# ------------------------------------------------------------------ precio que se muestra en la tarjeta
def test_precio_principal_gana_luego_el_mas_bajo_y_sin_precios_es_null(client, catalogo):
    por_nombre = {n["nombre_negocio"]: n for n in explorar(client)["items"]}
    assert por_nombre["Taller Don Pepe"]["precio"] == {  # tiene uno marcado como principal (850) aunque hay uno más barato
        "id": por_nombre["Taller Don Pepe"]["precio"]["id"], "descripcion": "Afinación", "monto": 850.0, "es_principal": True,
    }
    assert por_nombre["Tacos El Güero"]["precio"]["monto"] == 15.0  # sin principal: el más bajo
    assert por_nombre["Perfumería Aroma"]["precio"]["monto"] == 320.5
    assert por_nombre["Artesanías Lupita"]["precio"] is None


# ------------------------------------------------------------------ q
@pytest.mark.parametrize(
    "q, esperados",
    [
        ("taller", ["Taller Don Pepe"]),
        ("TALLER", ["Taller Don Pepe"]),
        ("güero", ["Tacos El Güero"]),
        ("guero", ["Tacos El Güero"]),  # sin acentos
        ("perfumeria", ["Perfumería Aroma"]),  # nombre de etiqueta y de negocio
        ("afinacion", ["Taller Don Pepe"]),  # descripción de un precio / servicio
        ("pastor", ["Tacos El Güero"]),  # platillo
        ("taller pepe", ["Taller Don Pepe"]),  # todas las palabras
        ("taller aroma", []),
        ("bordados", ["Artesanías Lupita"]),  # en la descripción
        ("durango", ["Mecánica Rápida del Norte"]),  # municipio / estado
        ("%", []),  # comodines SQL se tratan como texto
        ("_", []),
        ("   ", None),  # solo espacios: equivale a sin filtro
    ],
)
def test_busqueda_por_texto(client, catalogo, q, esperados):
    cuerpo = explorar(client, q=q)
    if esperados is None:
        assert cuerpo["total"] == 5
    else:
        assert sorted(nombres(cuerpo)) == sorted(esperados)


def test_busqueda_por_nombre_de_etiqueta(client, catalogo):
    assert sorted(nombres(explorar(client, q="mecanica"))) == ["Mecánica Rápida del Norte", "Taller Don Pepe"]


# ------------------------------------------------------------------ tag
def test_filtro_por_una_o_varias_etiquetas(client, catalogo, tags):
    assert sorted(nombres(explorar(client, tag=tags["Mecánica"]))) == ["Mecánica Rápida del Norte", "Taller Don Pepe"]
    # varias etiquetas: coincide con cualquiera de ellas
    cuerpo = explorar(client, tag=[tags["Comida"], tags["Perfumería"]])
    assert sorted(nombres(cuerpo)) == ["Perfumería Aroma", "Tacos El Güero"]
    # sin duplicados aunque un negocio tenga varias de las etiquetas pedidas
    cuerpo = explorar(client, tag=[tags["Hecho a mano"], tags["Perfumería"]])
    assert cuerpo["total"] == 2 and len(cuerpo["items"]) == 2
    assert explorar(client, tag=tags["Tareas"])["total"] == 0


def test_filtros_combinados(client, catalogo, tags):
    cuerpo = explorar(client, tag=tags["Mecánica"], zona="Durango, Durango")
    assert nombres(cuerpo) == ["Mecánica Rápida del Norte"]
    assert explorar(client, tag=tags["Mecánica"], q="pepe", zona="Durango, Durango")["total"] == 0


# ------------------------------------------------------------------ zona
def test_filtro_por_zona_municipio_y_estado(client, catalogo):
    assert explorar(client, zona="Sombrerete, Zacatecas")["total"] == 3
    assert explorar(client, zona="Fresnillo, Zacatecas")["total"] == 1
    assert explorar(client, zona="Durango, Durango")["total"] == 1
    assert explorar(client, zona="Fresnillo, Durango")["total"] == 0  # el estado también debe coincidir
    assert explorar(client, zona="Nada, Nada")["total"] == 0


def test_zona_ignora_mayusculas_acentos_y_espacios(client, catalogo):
    assert explorar(client, zona="  sombrerete ,ZACATECAS ")["total"] == 3


@pytest.mark.parametrize("zona", ["Sombrerete", ",", "Sombrerete,", ", Zacatecas", " , "])
def test_zona_con_formato_invalido_422(client, catalogo, zona):
    assert client.get("/api/explore/", params={"zona": zona}).status_code == 422


# ------------------------------------------------------------------ ordenar_por
def test_ordenar_por_calificacion(client, catalogo):
    cuerpo = explorar(client, ordenar_por="calificacion")
    assert nombres(cuerpo)[:3] == ["Artesanías Lupita", "Taller Don Pepe", "Tacos El Güero"]  # 5.0, 4.5, 3.0
    promedios = [n["promedio_estrellas"] for n in cuerpo["items"]]
    assert promedios == sorted(promedios, reverse=True)


def test_ordenar_por_fecha(client, catalogo):
    assert nombres(explorar(client, ordenar_por="fecha"))[0] == "Mecánica Rápida del Norte"


def test_cercania_con_solo_zona_equivale_al_filtro(client, catalogo):
    cuerpo = explorar(client, ordenar_por="cercania", zona="Sombrerete, Zacatecas")
    assert nombres(cuerpo) == ["Taller Don Pepe", "Tacos El Güero", "Perfumería Aroma"]  # 4.5, 3.0, 0


def test_cercania_sin_solo_zona_pone_primero_la_zona_del_usuario(client, catalogo):
    cuerpo = explorar(client, ordenar_por="cercania", zona="Sombrerete, Zacatecas", solo_zona=False)
    assert cuerpo["total"] == 5
    assert [n["municipio"] for n in cuerpo["items"]] == ["Sombrerete"] * 3 + ["Fresnillo", "Durango"]
    # dentro de cada grupo, mejor calificados primero
    assert nombres(cuerpo)[:3] == ["Taller Don Pepe", "Tacos El Güero", "Perfumería Aroma"]
    assert nombres(cuerpo)[3] == "Artesanías Lupita"


def test_cercania_requiere_zona(client, catalogo):
    r = client.get("/api/explore/", params={"ordenar_por": "cercania"})
    assert r.status_code == 422 and "zona" in r.json()["detail"]


# ------------------------------------------------------------------ paginación y validación
def test_paginacion(client, catalogo):
    p1 = explorar(client, limit=2, page=1)
    p2 = explorar(client, limit=2, page=2)
    p3 = explorar(client, limit=2, page=3)
    assert (p1["total"], p1["pages"], len(p1["items"])) == (5, 3, 2)
    assert len(p2["items"]) == 2 and len(p3["items"]) == 1
    todos = nombres(p1) + nombres(p2) + nombres(p3)
    assert len(set(todos)) == 5  # sin repetidos entre páginas
    vacia = explorar(client, limit=2, page=4)
    assert vacia["items"] == [] and vacia["total"] == 5


@pytest.mark.parametrize(
    "params",
    [{"page": 0}, {"limit": 0}, {"limit": 51}, {"ordenar_por": "precio"}, {"tag": "abc"}, {"q": "x" * 101}, {"page": "uno"}],
)
def test_parametros_invalidos_422(client, params):
    assert client.get("/api/explore/", params=params).status_code == 422


def test_la_busqueda_refleja_cambios_de_etiquetas(client, catalogo, sa, tags):
    # al renombrar una etiqueta, la búsqueda por el nombre nuevo encuentra los negocios
    r = client.put(f"/api/admin/tags/{tags['Comida']}", json={"nombre": "Antojitos"}, headers=sa.headers)
    assert r.status_code == 200
    assert nombres(explorar(client, q="antojitos")) == ["Tacos El Güero"]
