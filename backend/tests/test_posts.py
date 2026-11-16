import pytest
from PIL import Image

from tests.conftest import MEDIA
from tests.utils import payload_negocio

PRECIOS = [
    {"descripcion": "Afinación", "monto": 850, "es_principal": False},
    {"descripcion": "Cambio de frenos", "monto": "600.50", "es_principal": True},
]


# ------------------------------------------------------------------ POST /api/posts/
def test_crear_negocio_completo(client, fab, u1, tags):
    r = client.post(
        "/api/posts/",
        json=payload_negocio([tags["Mecánica"], tags["Servicios"]], precios=PRECIOS),
        headers=u1.headers,
    )
    assert r.status_code == 201, r.text
    n = r.json()
    assert n["propietario_id"] == u1.id
    assert n["verificado"] is False
    assert n["promedio_estrellas"] == 0 and n["total_resenas"] == 0
    assert n["zona"] == "Sombrerete, Zacatecas"
    assert {t["nombre"] for t in n["tags"]} == {"Mecánica", "Servicios"}
    assert n["telefono"] == "4331234567" and n["whatsapp"] == "+524331234567"  # normalizados
    assert [p["monto"] for p in n["precios"]] == [850.0, 600.5]
    assert n["precio"]["descripcion"] == "Cambio de frenos"  # el principal gana
    assert n["imagenes"] == []
    assert n["qr_code_url"] == f"/media/qr/negocio-{n['id']}.png"


def test_crear_negocio_genera_el_qr_en_disco(client, fab, u1, tags):
    n = fab.negocio(u1, [tags["Comida"]])
    archivo = MEDIA / "qr" / f"negocio-{n['id']}.png"
    assert archivo.exists()
    assert archivo.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
    assert client.get(n["qr_code_url"]).status_code == 200  # servido por /media


def test_el_usuario_no_puede_autoverificarse(client, u1, tags):
    r = client.post(
        "/api/posts/", json={**payload_negocio([tags["Comida"]]), "verificado": True}, headers=u1.headers
    )
    assert r.status_code == 201
    assert r.json()["verificado"] is False


def test_solo_un_negocio_por_usuario(client, fab, u1, tags):
    fab.negocio(u1, [tags["Comida"]])
    r = client.post("/api/posts/", json=payload_negocio([tags["Comida"]]), headers=u1.headers)
    assert r.status_code == 409
    assert "uno por usuario" in r.json()["detail"]


def test_crear_requiere_autenticacion(client, tags):
    assert client.post("/api/posts/", json=payload_negocio([tags["Comida"]])).status_code == 401


@pytest.mark.parametrize(
    "cambios",
    [
        {"tag_ids": []},  # al menos una etiqueta
        {"tag_ids": [1, 2, 3, 4, 5]},  # máximo 4
        {"tag_ids": [1, 1]},  # repetidas
        {"tag_ids": [999]},  # inexistente
        {"telefono": None, "whatsapp": None},  # sin contacto
        {"telefono": "abc"},
        {"telefono": "123"},
        {"nombre_negocio": "A"},
        {"descripcion": "corta"},
        {"municipio": ""},
        {"precios": [{"descripcion": "X", "monto": -5}]},
        {"precios": [{"descripcion": "X", "monto": 1.999}]},
        {"precios": [{"descripcion": "", "monto": 5}]},
        {"precios": [{"descripcion": "A", "monto": 1, "es_principal": True}, {"descripcion": "B", "monto": 2, "es_principal": True}]},
        {"precios": [{"descripcion": f"P{i}", "monto": i} for i in range(21)]},
    ],
)
def test_crear_valida_los_datos(client, u1, tags, cambios):
    datos = payload_negocio([tags["Comida"]])
    datos.update(cambios)  # los ids 1..6 existen (fixture `tags`); el 999 no
    r = client.post("/api/posts/", json=datos, headers=u1.headers)
    assert r.status_code == 422, r.text
    assert client.get("/api/posts/me", headers=u1.headers).status_code == 404  # nada se guardó


def test_maximo_cuatro_etiquetas_permitidas(client, u1, tags):
    r = client.post("/api/posts/", json=payload_negocio(list(tags.values())[:4]), headers=u1.headers)
    assert r.status_code == 201
    assert len(r.json()["tags"]) == 4


# ------------------------------------------------------------------ GET /api/posts/{id} y /me
def test_detalle_es_publico(client, fab, u1, tags):
    n = fab.negocio(u1, [tags["Comida"]], precios=PRECIOS)
    r = client.get(f"/api/posts/{n['id']}")
    assert r.status_code == 200
    assert r.json()["id"] == n["id"] and r.json()["descripcion"] == n["descripcion"]
    assert "email" not in str(r.json())  # no expone datos privados del dueño


def test_detalle_inexistente_404(client):
    assert client.get("/api/posts/12345").status_code == 404


def test_mi_negocio(client, fab, u1, u2, tags):
    assert client.get("/api/posts/me", headers=u1.headers).status_code == 404
    n = fab.negocio(u1, [tags["Comida"]])
    r = client.get("/api/posts/me", headers=u1.headers)
    assert r.status_code == 200 and r.json()["id"] == n["id"]
    assert client.get("/api/posts/me", headers=u2.headers).status_code == 404
    assert client.get("/api/posts/me").status_code == 401


# ------------------------------------------------------------------ PATCH /api/posts/{id}
def test_propietario_actualiza_parcialmente(client, fab, u1, tags):
    n = fab.negocio(u1, [tags["Comida"]], precios=PRECIOS)
    r = client.patch(
        f"/api/posts/{n['id']}",
        json={
            "nombre_negocio": "Nuevo nombre",
            "municipio": "Fresnillo",
            "tag_ids": [tags["Servicios"], tags["Tareas"]],
            "precios": [{"descripcion": "Clase", "monto": 100}],
        },
        headers=u1.headers,
    )
    assert r.status_code == 200, r.text
    nuevo = r.json()
    assert nuevo["nombre_negocio"] == "Nuevo nombre"
    assert nuevo["zona"] == "Fresnillo, Zacatecas"
    assert {t["nombre"] for t in nuevo["tags"]} == {"Servicios", "Tareas"}
    assert [p["descripcion"] for p in nuevo["precios"]] == ["Clase"]
    assert nuevo["descripcion"] == n["descripcion"]  # lo no enviado se conserva
    assert nuevo["fecha_actualizacion"] >= n["fecha_actualizacion"]
    # la búsqueda ya refleja el cambio
    assert client.get("/api/explore/", params={"q": "fresnillo"}).json()["total"] == 1
    assert client.get("/api/explore/", params={"q": "sombrerete"}).json()["total"] == 0


def test_actualizar_puede_quitar_un_medio_de_contacto_pero_no_ambos(client, fab, u1, tags):
    n = fab.negocio(u1, [tags["Comida"]])
    ok = client.patch(f"/api/posts/{n['id']}", json={"whatsapp": None}, headers=u1.headers)
    assert ok.status_code == 200 and ok.json()["whatsapp"] is None
    mal = client.patch(f"/api/posts/{n['id']}", json={"telefono": None}, headers=u1.headers)
    assert mal.status_code == 422
    assert client.get(f"/api/posts/{n['id']}").json()["telefono"] == "4331234567"  # sin cambios


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"nombre_negocio": None},
        {"tag_ids": []},
        {"tag_ids": [1, 2, 3, 4, 5]},
        {"tag_ids": [999]},
        {"precios": None},
        {"telefono": "xx"},
    ],
)
def test_actualizar_valida_los_datos(client, fab, u1, tags, cuerpo):
    n = fab.negocio(u1, [tags["Comida"]])
    assert client.patch(f"/api/posts/{n['id']}", json=cuerpo, headers=u1.headers).status_code == 422


def test_actualizar_regenera_el_qr(client, fab, u1, tags):
    n = fab.negocio(u1, [tags["Comida"]])
    archivo = MEDIA / "qr" / f"negocio-{n['id']}.png"
    archivo.unlink()
    assert client.patch(f"/api/posts/{n['id']}", json={"direccion": "Calle Nueva 55"}, headers=u1.headers).status_code == 200
    assert archivo.exists()


def test_no_se_pueden_editar_negocios_ajenos(client, fab, u1, u2, admin, tags):
    n = fab.negocio(u1, [tags["Comida"]])
    for quien in (u2, admin):  # en /posts solo edita el dueño; los admins moderan en /admin
        r = client.patch(f"/api/posts/{n['id']}", json={"nombre_negocio": "Hackeado"}, headers=quien.headers)
        assert r.status_code == 403
    assert client.patch(f"/api/posts/{n['id']}", json={"nombre_negocio": "X" * 5}).status_code == 401
    assert client.patch("/api/posts/9999", json={"nombre_negocio": "Nada"}, headers=u1.headers).status_code == 404
    assert client.get(f"/api/posts/{n['id']}").json()["nombre_negocio"] == "Taller Don Pepe"


# ------------------------------------------------------------------ DELETE /api/posts/{id}
def test_propietario_elimina_su_negocio_y_sus_archivos(client, fab, u1, tags):
    from tests.utils import archivo

    n = fab.negocio(u1, [tags["Comida"]])
    client.post(f"/api/posts/{n['id']}/imagenes", files=[archivo()], headers=u1.headers)
    assert (MEDIA / "negocios" / str(n["id"])).exists()

    assert client.delete(f"/api/posts/{n['id']}", headers=u1.headers).status_code == 204
    assert client.get(f"/api/posts/{n['id']}").status_code == 404
    assert not (MEDIA / "negocios" / str(n["id"])).exists()
    assert not (MEDIA / "qr" / f"negocio-{n['id']}.png").exists()
    # y ahora puede publicar uno nuevo
    assert client.post("/api/posts/", json=payload_negocio([tags["Comida"]]), headers=u1.headers).status_code == 201


def test_no_se_pueden_eliminar_negocios_ajenos(client, fab, u1, u2, tags):
    n = fab.negocio(u1, [tags["Comida"]])
    assert client.delete(f"/api/posts/{n['id']}", headers=u2.headers).status_code == 403
    assert client.delete(f"/api/posts/{n['id']}").status_code == 401
    assert client.delete("/api/posts/9999", headers=u1.headers).status_code == 404
    assert client.get(f"/api/posts/{n['id']}").status_code == 200


# ------------------------------------------------------------------ GET /api/posts/ (listado)
def test_listado_de_posts_usa_el_mismo_motor_que_explore(client, catalogo, tags):
    params = {"q": "mecanica", "ordenar_por": "calificacion", "limit": 5}
    assert client.get("/api/posts/", params=params).json() == client.get("/api/explore/", params=params).json()
    r = client.get("/api/posts/", params={"tag": tags["Comida"]})
    assert r.status_code == 200 and r.json()["total"] == 1


# ------------------------------------------------------------------ GET /api/posts/{id}/qr
def test_descargar_qr(client, fab, u1, tags):
    n = fab.negocio(u1, [tags["Comida"]])
    r = client.get(f"/api/posts/{n['id']}/qr")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert "inline" in r.headers["content-disposition"]
    assert r.content[:8] == b"\x89PNG\r\n\x1a\n"
    d = client.get(f"/api/posts/{n['id']}/qr", params={"descargar": True})
    assert "attachment" in d.headers["content-disposition"]
    assert f"qr-canaplace-{n['id']}.png" in d.headers["content-disposition"]


def test_qr_se_regenera_si_falta_el_archivo(client, fab, u1, tags):
    n = fab.negocio(u1, [tags["Comida"]])
    (MEDIA / "qr" / f"negocio-{n['id']}.png").unlink()
    assert client.get(f"/api/posts/{n['id']}/qr").status_code == 200
    assert (MEDIA / "qr" / f"negocio-{n['id']}.png").exists()


def test_qr_de_negocio_inexistente_404(client):
    assert client.get("/api/posts/777/qr").status_code == 404


def test_el_qr_apunta_a_la_url_publica_del_negocio(client, fab, u1, tags):
    zxingcpp = pytest.importorskip("zxingcpp")
    n = fab.negocio(u1, [tags["Comida"]])
    imagen = Image.open(MEDIA / "qr" / f"negocio-{n['id']}.png")
    leidos = zxingcpp.read_barcodes(imagen)  # decodifica el QR como lo haría un celular
    assert [c.text for c in leidos] == [f"https://canaplace.com/negocio/{n['id']}"]


# ------------------------------------------------------------------ GET /api/posts/{id}/relacionados
def test_relacionados_por_etiquetas_compartidas(client, catalogo):
    n1, n4, n5 = catalogo["n1"], catalogo["n4"], catalogo["n5"]
    # n1 [Mecánica, Servicios] comparte Mecánica con n5; nadie más
    r = client.get(f"/api/posts/{n1['id']}/relacionados")
    assert r.status_code == 200
    assert [x["id"] for x in r.json()] == [n5["id"]]
    # n4 [Perfumería, Hecho a mano] comparte con n3 (Hecho a mano)
    ids = [x["id"] for x in client.get(f"/api/posts/{n4['id']}/relacionados").json()]
    assert ids == [catalogo["n3"]["id"]]


def test_relacionados_prioriza_mas_etiquetas_en_comun_y_excluye_el_propio(client, fab, sa, tags):
    base = fab.negocio(fab.registrar(), [tags["Mecánica"], tags["Servicios"], tags["Tareas"]])
    uno = fab.negocio(fab.registrar(), [tags["Mecánica"]])
    dos = fab.negocio(fab.registrar(), [tags["Mecánica"], tags["Servicios"]])
    ids = [x["id"] for x in client.get(f"/api/posts/{base['id']}/relacionados").json()]
    assert ids == [dos["id"], uno["id"]]
    assert base["id"] not in ids
    assert len(client.get(f"/api/posts/{base['id']}/relacionados", params={"limit": 1}).json()) == 1


def test_relacionados_validaciones(client, catalogo):
    assert client.get("/api/posts/99999/relacionados").status_code == 404
    assert client.get(f"/api/posts/{catalogo['n1']['id']}/relacionados", params={"limit": 0}).status_code == 422
