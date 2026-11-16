import pytest


def test_listar_categorias_con_conteo(client, catalogo, tags):
    r = client.get("/api/categories/")
    assert r.status_code == 200
    cuerpo = r.json()
    conteo = {c["nombre"]: c["total_negocios"] for c in cuerpo}
    assert conteo == {
        "Mecánica": 2, "Hecho a mano": 2, "Comida": 1, "Perfumería": 1, "Servicios": 1, "Tareas": 0,
    }
    # ordenadas por número de negocios (desc) y luego por nombre
    assert [c["nombre"] for c in cuerpo] == ["Hecho a mano", "Mecánica", "Comida", "Perfumería", "Servicios", "Tareas"]
    assert {"id", "nombre", "icono", "total_negocios"} == set(cuerpo[0])
    assert next(c for c in cuerpo if c["nombre"] == "Comida")["icono"] == "🍽️"


def test_solo_con_negocios_oculta_las_vacias(client, catalogo):
    nombres = [c["nombre"] for c in client.get("/api/categories/", params={"solo_con_negocios": True}).json()]
    assert "Tareas" not in nombres and len(nombres) == 5


def test_categorias_sin_etiquetas(client):
    assert client.get("/api/categories/").json() == []


def test_negocios_de_una_categoria(client, catalogo, tags):
    r = client.get(f"/api/categories/{tags['Mecánica']}/posts")
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["total"] == 2
    assert sorted(n["nombre_negocio"] for n in cuerpo["items"]) == ["Mecánica Rápida del Norte", "Taller Don Pepe"]
    assert all("Mecánica" in [t["nombre"] for t in n["tags"]] for n in cuerpo["items"])


def test_categoria_vacia_devuelve_lista_vacia(client, catalogo, tags):
    cuerpo = client.get(f"/api/categories/{tags['Tareas']}/posts").json()
    assert cuerpo["items"] == [] and cuerpo["total"] == 0


def test_categoria_paginada_y_con_filtros_extra(client, catalogo, tags):
    p1 = client.get(f"/api/categories/{tags['Hecho a mano']}/posts", params={"limit": 1}).json()
    p2 = client.get(f"/api/categories/{tags['Hecho a mano']}/posts", params={"limit": 1, "page": 2}).json()
    assert (p1["total"], p1["pages"]) == (2, 2)
    assert p1["items"][0]["id"] != p2["items"][0]["id"]
    zona = client.get(f"/api/categories/{tags['Mecánica']}/posts", params={"zona": "Durango, Durango"}).json()
    assert [n["nombre_negocio"] for n in zona["items"]] == ["Mecánica Rápida del Norte"]
    ordenadas = client.get(f"/api/categories/{tags['Hecho a mano']}/posts", params={"ordenar_por": "calificacion"}).json()
    assert ordenadas["items"][0]["nombre_negocio"] == "Artesanías Lupita"


def test_la_categoria_ignora_el_parametro_tag_de_la_url(client, catalogo, tags):
    r = client.get(f"/api/categories/{tags['Comida']}/posts", params={"tag": tags["Mecánica"]})
    assert [n["nombre_negocio"] for n in r.json()["items"]] == ["Tacos El Güero"]


def test_categoria_inexistente_404(client, catalogo):
    assert client.get("/api/categories/9999/posts").status_code == 404


@pytest.mark.parametrize("params", [{"page": 0}, {"limit": 100}, {"zona": "sin-coma"}])
def test_categoria_parametros_invalidos(client, catalogo, tags, params):
    assert client.get(f"/api/categories/{tags['Comida']}/posts", params=params).status_code == 422


def test_los_conteos_cambian_al_eliminar_un_negocio(client, catalogo, tags, sa):
    antes = {c["nombre"]: c["total_negocios"] for c in client.get("/api/categories/").json()}
    assert client.delete(f"/api/admin/negocios/{catalogo['n1']['id']}", headers=sa.headers).status_code == 204
    despues = {c["nombre"]: c["total_negocios"] for c in client.get("/api/categories/").json()}
    assert despues["Mecánica"] == antes["Mecánica"] - 1 and despues["Servicios"] == 0
