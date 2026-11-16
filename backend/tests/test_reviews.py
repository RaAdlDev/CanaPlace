import pytest


@pytest.fixture
def negocio(fab, u1, tags):
    return fab.negocio(u1, [tags["Comida"]])


# ------------------------------------------------------------------ POST /api/posts/{id}/resenas
def test_crear_resena_actualiza_el_promedio(client, fab, negocio, u2, u3):
    r = client.post(
        f"/api/posts/{negocio['id']}/resenas", json={"estrellas": 5, "comentario": "  Excelente  "}, headers=u2.headers
    )
    assert r.status_code == 201
    assert r.json()["estrellas"] == 5 and r.json()["comentario"] == "Excelente"
    assert r.json()["autor_nombre"] == "Usuario Dos" and r.json()["user_id"] == u2.id

    fab.resena(u3, negocio["id"], 2)
    detalle = client.get(f"/api/posts/{negocio['id']}").json()
    assert detalle["promedio_estrellas"] == 3.5 and detalle["total_resenas"] == 2


def test_promedio_se_redondea_a_dos_decimales(client, fab, negocio, u2, u3, sa):
    for cuenta, estrellas in ((u2, 5), (u3, 5), (sa, 4)):
        fab.resena(cuenta, negocio["id"], estrellas)
    assert client.get(f"/api/posts/{negocio['id']}").json()["promedio_estrellas"] == 4.67


def test_una_resena_por_usuario(client, fab, negocio, u2):
    fab.resena(u2, negocio["id"], 4)
    r = client.post(f"/api/posts/{negocio['id']}/resenas", json={"estrellas": 1}, headers=u2.headers)
    assert r.status_code == 409


def test_no_puedes_calificar_tu_propio_negocio(client, negocio, u1):
    r = client.post(f"/api/posts/{negocio['id']}/resenas", json={"estrellas": 5}, headers=u1.headers)
    assert r.status_code == 403


@pytest.mark.parametrize("cuerpo", [{"estrellas": 0}, {"estrellas": 6}, {"estrellas": "x"}, {}, {"estrellas": 3, "comentario": "x" * 1001}])
def test_resena_valida_los_datos(client, negocio, u2, cuerpo):
    assert client.post(f"/api/posts/{negocio['id']}/resenas", json=cuerpo, headers=u2.headers).status_code == 422


def test_crear_resena_requiere_login_y_negocio_existente(client, negocio, u2):
    assert client.post(f"/api/posts/{negocio['id']}/resenas", json={"estrellas": 4}).status_code == 401
    assert client.post("/api/posts/9999/resenas", json={"estrellas": 4}, headers=u2.headers).status_code == 404


def test_comentario_es_opcional(client, negocio, u2):
    r = client.post(f"/api/posts/{negocio['id']}/resenas", json={"estrellas": 4}, headers=u2.headers)
    assert r.status_code == 201 and r.json()["comentario"] is None


# ------------------------------------------------------------------ GET /api/posts/{id}/resenas
def test_listar_resenas_paginadas_mas_recientes_primero(client, fab, negocio, u2, u3, sa):
    ids = [fab.resena(c, negocio["id"], e, f"c{e}")["id"] for c, e in ((u2, 5), (u3, 4), (sa, 3))]
    r = client.get(f"/api/posts/{negocio['id']}/resenas", params={"limit": 2})
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["total"] == 3 and cuerpo["pages"] == 2 and cuerpo["page"] == 1
    assert [x["id"] for x in cuerpo["items"]] == [ids[2], ids[1]]
    pagina2 = client.get(f"/api/posts/{negocio['id']}/resenas", params={"limit": 2, "page": 2}).json()
    assert [x["id"] for x in pagina2["items"]] == [ids[0]]


def test_listar_resenas_validaciones(client, negocio):
    assert client.get(f"/api/posts/{negocio['id']}/resenas").json()["items"] == []
    assert client.get("/api/posts/9999/resenas").status_code == 404
    assert client.get(f"/api/posts/{negocio['id']}/resenas", params={"limit": 51}).status_code == 422
    assert client.get(f"/api/posts/{negocio['id']}/resenas", params={"page": 0}).status_code == 422


# ------------------------------------------------------------------ PATCH /api/resenas/{id}
def test_autor_edita_su_resena_y_se_recalcula(client, fab, negocio, u2, u3):
    resena = fab.resena(u2, negocio["id"], 5)
    fab.resena(u3, negocio["id"], 3)
    r = client.patch(f"/api/resenas/{resena['id']}", json={"estrellas": 1, "comentario": "Cambié de opinión"}, headers=u2.headers)
    assert r.status_code == 200 and r.json()["estrellas"] == 1
    assert client.get(f"/api/posts/{negocio['id']}").json()["promedio_estrellas"] == 2.0
    solo_comentario = client.patch(f"/api/resenas/{resena['id']}", json={"comentario": "Otro"}, headers=u2.headers)
    assert solo_comentario.json()["estrellas"] == 1 and solo_comentario.json()["comentario"] == "Otro"


def test_editar_resena_ajena_prohibido(client, fab, negocio, u2, u3, admin):
    resena = fab.resena(u2, negocio["id"], 5)
    for quien in (u3, admin):
        assert client.patch(f"/api/resenas/{resena['id']}", json={"estrellas": 1}, headers=quien.headers).status_code == 403
    assert client.patch(f"/api/resenas/{resena['id']}", json={"estrellas": 1}).status_code == 401
    assert client.patch("/api/resenas/9999", json={"estrellas": 1}, headers=u2.headers).status_code == 404
    assert client.get(f"/api/posts/{negocio['id']}").json()["promedio_estrellas"] == 5.0


@pytest.mark.parametrize("cuerpo", [{}, {"estrellas": 9}, {"estrellas": None}])
def test_editar_resena_valida(client, fab, negocio, u2, cuerpo):
    resena = fab.resena(u2, negocio["id"], 5)
    assert client.patch(f"/api/resenas/{resena['id']}", json=cuerpo, headers=u2.headers).status_code == 422


# ------------------------------------------------------------------ DELETE /api/resenas/{id}
def test_autor_elimina_su_resena_y_vuelve_a_cero(client, fab, negocio, u2):
    resena = fab.resena(u2, negocio["id"], 4)
    assert client.delete(f"/api/resenas/{resena['id']}", headers=u2.headers).status_code == 204
    detalle = client.get(f"/api/posts/{negocio['id']}").json()
    assert detalle["promedio_estrellas"] == 0 and detalle["total_resenas"] == 0
    # y puede volver a calificar
    assert client.post(f"/api/posts/{negocio['id']}/resenas", json={"estrellas": 2}, headers=u2.headers).status_code == 201


def test_admin_puede_moderar_resenas(client, fab, negocio, u2, u3, admin, sa):
    r1, r2 = fab.resena(u2, negocio["id"], 5), fab.resena(u3, negocio["id"], 1)
    assert client.delete(f"/api/resenas/{r2['id']}", headers=admin.headers).status_code == 204
    assert client.delete(f"/api/resenas/{r1['id']}", headers=sa.headers).status_code == 204
    assert client.get(f"/api/posts/{negocio['id']}").json()["total_resenas"] == 0


def test_eliminar_resena_ajena_prohibido(client, fab, negocio, u1, u2, u3):
    resena = fab.resena(u2, negocio["id"], 4)
    for quien in (u3, u1):  # ni otro usuario ni el dueño del negocio
        assert client.delete(f"/api/resenas/{resena['id']}", headers=quien.headers).status_code == 403
    assert client.delete(f"/api/resenas/{resena['id']}").status_code == 401
    assert client.delete("/api/resenas/9999", headers=u2.headers).status_code == 404
    assert client.get(f"/api/posts/{negocio['id']}").json()["total_resenas"] == 1


# ------------------------------------------------------------------ GET /api/posts/{id}/resenas/mia
def test_mi_resena(client, fab, negocio, u2, u3):
    url = f"/api/posts/{negocio['id']}/resenas/mia"
    assert client.get(url, headers=u2.headers).json() is None  # aún no califica
    resena = fab.resena(u2, negocio["id"], 4, "Muy bien")
    mia = client.get(url, headers=u2.headers)
    assert mia.status_code == 200 and mia.json()["id"] == resena["id"] and mia.json()["comentario"] == "Muy bien"
    assert client.get(url, headers=u3.headers).json() is None  # la de otro usuario no cuenta como suya


def test_mi_resena_requiere_login_y_negocio_existente(client, negocio, u2):
    assert client.get(f"/api/posts/{negocio['id']}/resenas/mia").status_code == 401
    assert client.get("/api/posts/9999/resenas/mia", headers=u2.headers).status_code == 404
