import pytest

from tests.conftest import MEDIA
from tests.utils import archivo

RUTAS_ADMIN = [
    ("get", "/api/admin/negocios"),
    ("patch", "/api/admin/negocios/1"),
    ("delete", "/api/admin/negocios/1"),
    ("patch", "/api/admin/negocios/1/verificacion"),
    ("get", "/api/admin/usuarios"),
    ("delete", "/api/admin/usuarios/1"),
    ("post", "/api/admin/tags"),
    ("put", "/api/admin/tags/1"),
    ("delete", "/api/admin/tags/1"),
]


@pytest.mark.parametrize("metodo, ruta", RUTAS_ADMIN)
def test_rutas_admin_exigen_ser_admin(client, u1, metodo, ruta):
    """Sin token -> 401; usuario normal -> 403 (el 403 se evalúa antes que cualquier validación)."""
    assert client.request(metodo.upper(), ruta, json={}).status_code == 401
    assert client.request(metodo.upper(), ruta, json={}, headers=u1.headers).status_code == 403


# ------------------------------------------------------------------ GET /api/admin/negocios
def test_listar_negocios_con_datos_del_propietario(client, catalogo, admin):
    r = client.get("/api/admin/negocios", headers=admin.headers)
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["total"] == 5
    primero = cuerpo["items"][0]
    assert primero["propietario_email"].endswith("@example.com") and primero["propietario_nombre"]
    assert {"verificado", "propietario_id", "fecha_creacion", "precio", "tags"} <= set(primero)


def test_listar_negocios_filtros(client, catalogo, admin, sa):
    h = admin.headers
    assert client.get("/api/admin/negocios", params={"verificado": True}, headers=h).json()["total"] == 2
    assert client.get("/api/admin/negocios", params={"verificado": False}, headers=h).json()["total"] == 3
    assert client.get("/api/admin/negocios", params={"q": "taller"}, headers=h).json()["total"] == 1
    por_calif = client.get("/api/admin/negocios", params={"ordenar_por": "calificacion"}, headers=h).json()
    assert por_calif["items"][0]["nombre_negocio"] == "Artesanías Lupita"
    pag = client.get("/api/admin/negocios", params={"limit": 2, "page": 3}, headers=sa.headers).json()
    assert pag["total"] == 5 and len(pag["items"]) == 1
    for malo in ({"limit": 0}, {"limit": 101}, {"ordenar_por": "x"}, {"page": 0}):
        assert client.get("/api/admin/negocios", params=malo, headers=h).status_code == 422


# ------------------------------------------------------------------ PATCH /api/admin/negocios/{id}
def test_admin_edita_cualquier_negocio(client, catalogo, admin, sa):
    n = catalogo["n2"]
    r = client.patch(
        f"/api/admin/negocios/{n['id']}",
        json={"nombre_negocio": "Tacos Moderados", "descripcion": "Texto corregido por moderación."},
        headers=admin.headers,
    )
    assert r.status_code == 200 and r.json()["nombre_negocio"] == "Tacos Moderados"
    assert client.patch(f"/api/admin/negocios/{n['id']}", json={"direccion": "Calle Super 1"}, headers=sa.headers).status_code == 200
    assert client.get(f"/api/posts/{n['id']}").json()["direccion"] == "Calle Super 1"


def test_admin_editar_validaciones(client, catalogo, admin):
    n = catalogo["n2"]
    assert client.patch(f"/api/admin/negocios/{n['id']}", json={"tag_ids": [999]}, headers=admin.headers).status_code == 422
    assert client.patch("/api/admin/negocios/9999", json={"direccion": "Calle X"}, headers=admin.headers).status_code == 404


# ------------------------------------------------------------------ DELETE /api/admin/negocios/{id}
def test_admin_elimina_negocio_con_sus_archivos(client, fab, u1, tags, admin):
    n = fab.negocio(u1, [tags["Comida"]])
    client.post(f"/api/posts/{n['id']}/imagenes", files=[archivo()], headers=u1.headers)
    fab.resena(admin, n["id"], 4)
    assert client.delete(f"/api/admin/negocios/{n['id']}", headers=admin.headers).status_code == 204
    assert client.get(f"/api/posts/{n['id']}").status_code == 404
    assert not (MEDIA / "negocios" / str(n["id"])).exists()
    assert client.get("/api/auth/me", headers=u1.headers).json()["negocio_id"] is None  # el dueño sigue existiendo
    assert client.delete(f"/api/admin/negocios/{n['id']}", headers=admin.headers).status_code == 404


# ------------------------------------------------------------------ PATCH /api/admin/negocios/{id}/verificacion
def test_otorgar_y_quitar_insignia(client, fab, u1, tags, admin):
    n = fab.negocio(u1, [tags["Comida"]])
    assert n["verificado"] is False
    r = client.patch(f"/api/admin/negocios/{n['id']}/verificacion", json={"verificado": True}, headers=admin.headers)
    assert r.status_code == 200 and r.json()["verificado"] is True
    assert client.get(f"/api/posts/{n['id']}").json()["verificado"] is True
    r = client.patch(f"/api/admin/negocios/{n['id']}/verificacion", json={"verificado": False}, headers=admin.headers)
    assert r.json()["verificado"] is False


def test_verificacion_validaciones(client, fab, u1, tags, admin):
    n = fab.negocio(u1, [tags["Comida"]])
    assert client.patch(f"/api/admin/negocios/{n['id']}/verificacion", json={}, headers=admin.headers).status_code == 422
    assert client.patch(f"/api/admin/negocios/{n['id']}/verificacion", json={"verificado": "quizá"}, headers=admin.headers).status_code == 422
    assert client.patch("/api/admin/negocios/9999/verificacion", json={"verificado": True}, headers=admin.headers).status_code == 404


def test_el_propietario_conserva_la_insignia_al_editar(client, fab, u1, tags, admin):
    n = fab.negocio(u1, [tags["Comida"]])
    fab.verificar(admin, n["id"])
    r = client.patch(f"/api/posts/{n['id']}", json={"nombre_negocio": "Nombre nuevo"}, headers=u1.headers)
    assert r.json()["verificado"] is True


# ------------------------------------------------------------------ GET /api/admin/usuarios
def test_listar_usuarios(client, catalogo, admin, sa):
    r = client.get("/api/admin/usuarios", headers=admin.headers)
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["total"] == 7  # super admin + admin + 5 dueños
    roles = {u["email"]: u["rol"] for u in cuerpo["items"]}
    assert roles["superadmin@example.com"] == "super_admin" and roles["admin@example.com"] == "admin"
    con_negocio = [u for u in cuerpo["items"] if u["negocio_id"]]
    assert len(con_negocio) == 5
    assert all("password" not in u and u["ultima_actividad"] for u in cuerpo["items"])


def test_listar_usuarios_filtros(client, catalogo, admin):
    h = admin.headers
    assert client.get("/api/admin/usuarios", params={"rol": "admin"}, headers=h).json()["total"] == 1
    assert client.get("/api/admin/usuarios", params={"rol": "super_admin"}, headers=h).json()["total"] == 1
    assert client.get("/api/admin/usuarios", params={"q": "dueno3"}, headers=h).json()["total"] == 1
    assert client.get("/api/admin/usuarios", params={"q": "DUEÑO 2"}, headers=h).json()["total"] == 1
    assert client.get("/api/admin/usuarios", params={"q": "%"}, headers=h).json()["total"] == 0
    assert client.get("/api/admin/usuarios", params={"limit": 3, "page": 3}, headers=h).json()["items"][0]["id"] > 0
    for malo in ({"rol": "jefe"}, {"limit": 0}, {"page": 0}):
        assert client.get("/api/admin/usuarios", params=malo, headers=h).status_code == 422


# ------------------------------------------------------------------ DELETE /api/admin/usuarios/{id}
def test_admin_elimina_usuario_con_negocio_y_resenas_y_se_recalculan_promedios(client, fab, catalogo, admin):
    n1, n2 = catalogo["n1"], catalogo["n2"]
    dueno2 = catalogo["duenos"][1]  # reseñó a n1 con 5 y es dueño de n2
    assert client.get(f"/api/posts/{n1['id']}").json()["promedio_estrellas"] == 4.5

    assert client.delete(f"/api/admin/usuarios/{dueno2.id}", headers=admin.headers).status_code == 204

    assert client.get(f"/api/posts/{n2['id']}").status_code == 404  # su negocio desapareció
    assert not (MEDIA / "negocios" / str(n2["id"])).exists()
    n1_nuevo = client.get(f"/api/posts/{n1['id']}").json()  # su reseña se fue: queda solo la de 4 estrellas
    assert n1_nuevo["promedio_estrellas"] == 4.0 and n1_nuevo["total_resenas"] == 1
    assert client.get("/api/admin/usuarios", params={"q": dueno2.email}, headers=admin.headers).json()["total"] == 0


def test_reglas_de_borrado_de_usuarios(client, fab, sa, admin, u1):
    otro_admin = fab.registrar("Otro admin", "admin2@example.com")
    client.patch(f"/api/super-admin/usuarios/{otro_admin.id}/rol", json={"rol": "admin"}, headers=sa.headers)

    assert client.delete(f"/api/admin/usuarios/{sa.id}", headers=admin.headers).status_code == 403  # nadie borra al super admin
    assert client.delete(f"/api/admin/usuarios/{sa.id}", headers=sa.headers).status_code == 400  # ni él mismo
    assert client.delete(f"/api/admin/usuarios/{admin.id}", headers=admin.headers).status_code == 400  # ni autoeliminarse
    assert client.delete(f"/api/admin/usuarios/{otro_admin.id}", headers=admin.headers).status_code == 403  # admin no borra admins
    assert client.delete("/api/admin/usuarios/9999", headers=admin.headers).status_code == 404

    assert client.delete(f"/api/admin/usuarios/{otro_admin.id}", headers=sa.headers).status_code == 204  # super admin sí
    assert client.delete(f"/api/admin/usuarios/{u1.id}", headers=admin.headers).status_code == 204  # admin borra usuarios
    assert client.get("/api/auth/me", headers=sa.headers).status_code == 200


# ------------------------------------------------------------------ etiquetas
def test_crear_etiqueta(client, admin):
    r = client.post("/api/admin/tags", json={"nombre": "  Barbería ", "icono": "💈"}, headers=admin.headers)
    assert r.status_code == 201
    assert r.json()["nombre"] == "Barbería" and r.json()["icono"] == "💈" and r.json()["id"]
    assert [c["nombre"] for c in client.get("/api/categories/").json()] == ["Barbería"]
    sin_icono = client.post("/api/admin/tags", json={"nombre": "Plomería"}, headers=admin.headers)
    assert sin_icono.status_code == 201 and sin_icono.json()["icono"] is None


def test_etiquetas_duplicadas_ignorando_mayusculas_y_acentos(client, admin):
    client.post("/api/admin/tags", json={"nombre": "Mecánica"}, headers=admin.headers)
    for repetido in ("mecánica", "MECANICA", " Mecanica "):
        assert client.post("/api/admin/tags", json={"nombre": repetido}, headers=admin.headers).status_code == 409


@pytest.mark.parametrize("cuerpo", [{}, {"nombre": ""}, {"nombre": "x"}, {"nombre": "x" * 41}, {"nombre": "Ok", "icono": "i" * 51}])
def test_crear_etiqueta_valida(client, admin, cuerpo):
    assert client.post("/api/admin/tags", json=cuerpo, headers=admin.headers).status_code == 422


def test_actualizar_etiqueta(client, admin, tags):
    r = client.put(f"/api/admin/tags/{tags['Tareas']}", json={"nombre": "Tareas escolares", "icono": "✏️"}, headers=admin.headers)
    assert r.status_code == 200 and r.json()["nombre"] == "Tareas escolares" and r.json()["icono"] == "✏️"
    # puede conservar su propio nombre (no choca consigo misma)
    assert client.put(f"/api/admin/tags/{tags['Tareas']}", json={"nombre": "Tareas escolares"}, headers=admin.headers).status_code == 200
    # pero no tomar el de otra
    assert client.put(f"/api/admin/tags/{tags['Tareas']}", json={"nombre": "comida"}, headers=admin.headers).status_code == 409
    assert client.put("/api/admin/tags/9999", json={"nombre": "Nada"}, headers=admin.headers).status_code == 404
    assert client.put(f"/api/admin/tags/{tags['Tareas']}", json={"nombre": "x"}, headers=admin.headers).status_code == 422


def test_eliminar_etiqueta_la_quita_de_los_negocios_y_de_la_busqueda(client, catalogo, admin, tags):
    n1 = catalogo["n1"]  # Mecánica + Servicios
    assert client.delete(f"/api/admin/tags/{tags['Servicios']}", headers=admin.headers).status_code == 204
    assert [t["nombre"] for t in client.get(f"/api/posts/{n1['id']}").json()["tags"]] == ["Mecánica"]
    assert "Servicios" not in [c["nombre"] for c in client.get("/api/categories/").json()]
    assert client.get("/api/explore/", params={"tag": tags["Servicios"]}).json()["total"] == 0
    assert client.get("/api/explore/", params={"q": "servicios"}).json()["total"] == 0  # ya no está en el texto de búsqueda
    assert client.get("/api/explore/").json()["total"] == 5  # los negocios siguen existiendo
    assert client.delete(f"/api/admin/tags/{tags['Servicios']}", headers=admin.headers).status_code == 404


def test_un_negocio_no_puede_usar_una_etiqueta_eliminada(client, fab, u1, tags, admin):
    client.delete(f"/api/admin/tags/{tags['Comida']}", headers=admin.headers)
    r = client.post("/api/posts/", json={"nombre_negocio": "Tacos", "descripcion": "Tacos de todo tipo.", "direccion": "Calle 1",
                                         "municipio": "Sombrerete", "estado": "Zacatecas", "telefono": "4331234567",
                                         "tag_ids": [tags["Comida"]]}, headers=u1.headers)
    assert r.status_code == 422
