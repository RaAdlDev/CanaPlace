"""Métricas globales y gestión de roles (solo super_admin)."""
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_super_admin
from app.models import ActividadDiaria, BusinessPost, Review, Rol, User
from app.routers.categories import conteo_por_tag
from app.schemas import ActividadOut, CambioRolIn, CategoriaOut, MetricasOut, PuntoActividad, UsuarioOut
from app.serializers import a_usuario
from app.services.actividad import hoy_utc

router = APIRouter(prefix="/api/super-admin", tags=["Super administración"])


@router.get("/metricas", response_model=MetricasOut)
def metricas(_: User = Depends(require_super_admin), db: Session = Depends(get_db)):
    """KPIs globales de la plataforma."""
    hoy = hoy_utc()

    def contar(modelo, *condiciones):
        return db.scalar(select(func.count(modelo.id)).where(*condiciones)) or 0

    def activos_desde(dias: int) -> int:
        desde = hoy - timedelta(days=dias - 1)
        return db.scalar(select(func.count(distinct(ActividadDiaria.user_id))).where(ActividadDiaria.fecha >= desde)) or 0

    return MetricasOut(
        total_usuarios=contar(User),
        total_negocios=contar(BusinessPost),
        negocios_verificados=contar(BusinessPost, BusinessPost.verificado.is_(True)),
        total_resenas=contar(Review),
        usuarios_activos_hoy=activos_desde(1),
        usuarios_activos_7_dias=activos_desde(7),
        usuarios_activos_30_dias=activos_desde(30),
    )


@router.get("/actividad", response_model=ActividadOut)
def actividad(
    periodo: Literal["dia", "semana"] = "dia",
    cantidad: int | None = Query(None, ge=1, le=365, description="Días (por defecto 30) o semanas (por defecto 12, máx. 52)"),
    _: User = Depends(require_super_admin),
    db: Session = Depends(get_db),
):
    """Usuarios activos únicos por día o por semana (semanas de lunes a domingo). Incluye periodos en cero."""
    hoy = hoy_utc()
    if periodo == "dia":
        cantidad = cantidad or 30
        inicio = hoy - timedelta(days=cantidad - 1)
        filas = db.execute(
            select(ActividadDiaria.fecha, func.count(ActividadDiaria.user_id))
            .where(ActividadDiaria.fecha >= inicio)
            .group_by(ActividadDiaria.fecha)
        ).all()
        por_dia = {fecha: total for fecha, total in filas}
        puntos = [
            PuntoActividad(inicio=inicio + timedelta(days=i), usuarios_activos=por_dia.get(inicio + timedelta(days=i), 0))
            for i in range(cantidad)
        ]
        return ActividadOut(periodo="dia", puntos=puntos)

    cantidad = cantidad or 12
    if cantidad > 52:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Máximo 52 semanas")
    lunes_actual = hoy - timedelta(days=hoy.weekday())
    primer_lunes = lunes_actual - timedelta(weeks=cantidad - 1)
    filas = db.execute(
        select(ActividadDiaria.fecha, ActividadDiaria.user_id).where(ActividadDiaria.fecha >= primer_lunes)
    ).all()
    usuarios_por_semana: dict = {}
    for fecha, user_id in filas:
        lunes = fecha - timedelta(days=fecha.weekday())
        usuarios_por_semana.setdefault(lunes, set()).add(user_id)
    puntos = [
        PuntoActividad(
            inicio=primer_lunes + timedelta(weeks=i),
            usuarios_activos=len(usuarios_por_semana.get(primer_lunes + timedelta(weeks=i), ())),
        )
        for i in range(cantidad)
    ]
    return ActividadOut(periodo="semana", puntos=puntos)


@router.get("/distribucion-tags", response_model=list[CategoriaOut])
def distribucion_tags(_: User = Depends(require_super_admin), db: Session = Depends(get_db)):
    """Distribución de negocios por categoría/etiqueta."""
    return conteo_por_tag(db)


@router.patch("/usuarios/{usuario_id}/rol", response_model=UsuarioOut)
def cambiar_rol(
    usuario_id: int,
    datos: CambioRolIn,
    _: User = Depends(require_super_admin),
    db: Session = Depends(get_db),
):
    """Promueve a `admin` o degrada a `usuario`. El super_admin es único y no se puede modificar."""
    usuario = db.get(User, usuario_id)
    if usuario is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuario no encontrado")
    if usuario.rol == Rol.super_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "No se puede cambiar el rol del super administrador")
    usuario.rol = Rol(datos.rol)
    db.commit()
    return a_usuario(usuario)
