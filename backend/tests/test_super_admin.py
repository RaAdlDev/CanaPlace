from datetime import timedelta

import pytest

from app.database import SessionLocal
from app.models import ActividadDiaria, User
from app.services.actividad import hoy_utc

RUTAS = [
    ("get", "/api/super-admin/metricas"),
    ("get", "/api/super-admin/actividad"),
    ("get", "/api/super-admin/distribucion-tags"),
    ("patch", "/api/super-admin/usuarios/1/rol"),
]


@pytest.mark.parametrize("metodo, ruta", RUTAS)
def test_solo_el_super_admin_puede_entrar(client, admin, u1, metodo, ruta):
    assert client.request(metodo.upper(), ruta, json={}).status_code == 401
    assert client.request(metodo.upper(), ruta, json={}, headers=u1.headers).status_code == 403
    assert client.request(metodo.upper(), ruta, json={}, headers=admin.headers).status_code == 403  # ni los admins


# ------------------------------------------------------------------ GET /api/super-admin/metricas
def test_metricas_en_cero_con_solo_el_super_admin(client, sa):
    r = client.get("/api/super-admin/metricas", headers=sa.headers)
    assert r.status_code == 200
    assert r.json() == {
        "total_usuarios": 1, "total_negocios": 0, "negocios_verificados": 0, "total_resenas": 0,
        "usuarios_activos_hoy": 1, "usuarios_activos_7_dias": 1, "usuarios_activos_30_dias": 1,
    }


def test_metricas_con_datos(client, catalogo, admin, sa):
    r = client.get("/api/super-admin/metricas", headers=sa.headers).json()
    assert r["total_usuarios"] == 7  # super admin + admin + 5 dueños
    assert r["total_negocios"] == 5
    assert r["negocios_verificados"] == 2
    assert r["total_resenas"] == 4
    assert r["usuarios_activos_hoy"] == 7


def test_metricas_de_actividad_por_ventanas_de_tiempo(client, sa, u1, u2):
    with SessionLocal() as db:
        hoy = hoy_utc()
        # u1 estuvo activo hace 3 días y hace 20; u2 hace 40 (fuera de la ventana de 30)
        db.add_all([
            ActividadDiaria(user_id=u1.id, fecha=hoy - timedelta(days=3)),
            ActividadDiaria(user_id=u1.id, fecha=hoy - timedelta(days=20)),
            ActividadDiaria(user_id=u2.id, fecha=hoy - timedelta(days=40)),
        ])
        # y ni u1 ni u2 estuvieron activos hoy
        db.query(ActividadDiaria).filter(ActividadDiaria.user_id.in_([u1.id, u2.id]), ActividadDiaria.fecha == hoy).delete()
        db.commit()
    r = client.get("/api/super-admin/metricas", headers=sa.headers).json()
    assert r["usuarios_activos_hoy"] == 1  # solo el super admin que consulta
    assert r["usuarios_activos_7_dias"] == 2  # sa + u1
    assert r["usuarios_activos_30_dias"] == 2
    assert r["total_usuarios"] == 3


# ------------------------------------------------------------------ GET /api/super-admin/actividad
def test_actividad_diaria_rellena_con_ceros(client, sa, u1):
    r = client.get("/api/super-admin/actividad", headers=sa.headers)
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["periodo"] == "dia" and len(cuerpo["puntos"]) == 30
    hoy = hoy_utc()
    assert cuerpo["puntos"][-1] == {"inicio": hoy.isoformat(), "usuarios_activos": 2}  # sa y u1 hoy
    assert cuerpo["puntos"][0]["inicio"] == (hoy - timedelta(days=29)).isoformat()
    assert sum(p["usuarios_activos"] for p in cuerpo["puntos"][:-1]) == 0
    fechas = [p["inicio"] for p in cuerpo["puntos"]]
    assert fechas == sorted(fechas)


def test_actividad_diaria_cantidad_personalizada(client, sa):
    r = client.get("/api/super-admin/actividad", params={"cantidad": 7}, headers=sa.headers).json()
    assert len(r["puntos"]) == 7


def test_actividad_semanal_cuenta_usuarios_unicos(client, sa, u1, u2):
    hoy = hoy_utc()
    lunes = hoy - timedelta(days=hoy.weekday())
    with SessionLocal() as db:
        db.add_all([
            ActividadDiaria(user_id=u1.id, fecha=lunes - timedelta(days=7)),  # semana pasada
            ActividadDiaria(user_id=u1.id, fecha=lunes - timedelta(days=5)),  # misma semana, otro día -> cuenta 1 vez
            ActividadDiaria(user_id=u2.id, fecha=lunes - timedelta(days=6)),
        ])
        db.commit()
    r = client.get("/api/super-admin/actividad", params={"periodo": "semana", "cantidad": 3}, headers=sa.headers).json()
    assert r["periodo"] == "semana" and len(r["puntos"]) == 3
    assert [p["inicio"] for p in r["puntos"]] == [
        (lunes - timedelta(weeks=2)).isoformat(), (lunes - timedelta(weeks=1)).isoformat(), lunes.isoformat(),
    ]
    assert [p["usuarios_activos"] for p in r["puntos"]] == [0, 2, 3]  # semana actual: sa, u1 y u2 se registraron hoy
    ultima = client.get("/api/super-admin/actividad", params={"periodo": "semana"}, headers=sa.headers).json()
    assert len(ultima["puntos"]) == 12  # por defecto 12 semanas


@pytest.mark.parametrize(
    "params", [{"periodo": "mes"}, {"cantidad": 0}, {"cantidad": 366}, {"periodo": "semana", "cantidad": 53}]
)
def test_actividad_valida_parametros(client, sa, params):
    assert client.get("/api/super-admin/actividad", params=params, headers=sa.headers).status_code == 422


def test_la_actividad_se_registra_una_vez_por_dia_aunque_haya_muchas_peticiones(client, sa, u1):
    for _ in range(5):
        client.get("/api/auth/me", headers=u1.headers)
    client.post("/api/auth/login", json={"email": u1.email, "password": "clave-segura-1"})
    with SessionLocal() as db:
        assert db.query(ActividadDiaria).filter_by(user_id=u1.id).count() == 1


def test_un_usuario_que_vuelve_otro_dia_suma_actividad_nueva(client, sa, u1):
    ayer = hoy_utc() - timedelta(days=1)
    with SessionLocal() as db:  # simula que su última visita fue ayer
        db.query(ActividadDiaria).filter_by(user_id=u1.id).delete()
        db.add(ActividadDiaria(user_id=u1.id, fecha=ayer))
        db.get(User, u1.id).ultima_actividad = ayer
        db.commit()
    client.get("/api/auth/me", headers=u1.headers)
    with SessionLocal() as db:
        fechas = sorted(a.fecha for a in db.query(ActividadDiaria).filter_by(user_id=u1.id))
        assert fechas == [ayer, hoy_utc()]
        assert db.get(User, u1.id).ultima_actividad == hoy_utc()


def test_actividad_es_resistente_a_peticiones_concurrentes(client, sa, u1):
    """Si ya existe la fila de hoy pero ultima_actividad quedó atrasada, se alinea sin duplicar ni fallar."""
    with SessionLocal() as db:
        db.get(User, u1.id).ultima_actividad = hoy_utc() - timedelta(days=1)
        db.commit()
    assert client.get("/api/auth/me", headers=u1.headers).status_code == 200
    with SessionLocal() as db:
        assert db.query(ActividadDiaria).filter_by(user_id=u1.id).count() == 1
        assert db.get(User, u1.id).ultima_actividad == hoy_utc()


# ------------------------------------------------------------------ GET /api/super-admin/distribucion-tags
def test_distribucion_de_negocios_por_tag(client, catalogo, sa):
    r = client.get("/api/super-admin/distribucion-tags", headers=sa.headers)
    assert r.status_code == 200
    assert {c["nombre"]: c["total_negocios"] for c in r.json()} == {
        "Mecánica": 2, "Hecho a mano": 2, "Comida": 1, "Perfumería": 1, "Servicios": 1, "Tareas": 0,
    }


# ------------------------------------------------------------------ PATCH /api/super-admin/usuarios/{id}/rol
def test_promover_y_degradar_administradores(client, sa, u1):
    r = client.patch(f"/api/super-admin/usuarios/{u1.id}/rol", json={"rol": "admin"}, headers=sa.headers)
    assert r.status_code == 200 and r.json()["rol"] == "admin"
    # el nuevo admin ya puede moderar (el rol se lee de la BD en cada petición, sin re-login)
    assert client.get("/api/admin/usuarios", headers=u1.headers).status_code == 200
    r = client.patch(f"/api/super-admin/usuarios/{u1.id}/rol", json={"rol": "usuario"}, headers=sa.headers)
    assert r.json()["rol"] == "usuario"
    assert client.get("/api/admin/usuarios", headers=u1.headers).status_code == 403


def test_el_super_admin_es_unico_e_inmodificable(client, sa, u1):
    assert client.patch(f"/api/super-admin/usuarios/{sa.id}/rol", json={"rol": "usuario"}, headers=sa.headers).status_code == 403
    # no existe forma de crear otro super_admin
    assert client.patch(f"/api/super-admin/usuarios/{u1.id}/rol", json={"rol": "super_admin"}, headers=sa.headers).status_code == 422


@pytest.mark.parametrize("cuerpo", [{}, {"rol": "jefe"}, {"rol": None}])
def test_cambiar_rol_valida(client, sa, u1, cuerpo):
    assert client.patch(f"/api/super-admin/usuarios/{u1.id}/rol", json=cuerpo, headers=sa.headers).status_code == 422


def test_cambiar_rol_de_usuario_inexistente_404(client, sa):
    assert client.patch("/api/super-admin/usuarios/9999/rol", json={"rol": "admin"}, headers=sa.headers).status_code == 404
