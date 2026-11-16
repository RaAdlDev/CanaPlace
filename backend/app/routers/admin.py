"""Moderación: negocios, insignias de verificación, usuarios y etiquetas (admin y super_admin)."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import BusinessPost, Rol, Tag, User
from app.schemas import (
    NegocioAdminOut,
    NegocioDetalle,
    NegocioUpdate,
    Pagina,
    TagIn,
    TagOut,
    UsuarioAdminOut,
    VerificacionIn,
)
from app.serializers import a_admin, a_detalle
from app.services.busqueda import Filtros, buscar, paginar
from app.services.negocios import (
    actualizar_negocio,
    cargar_negocio,
    eliminar_negocio,
    eliminar_usuario,
    refrescar_texto_busqueda,
)
from app.services.texto import normalizar

router = APIRouter(prefix="/api/admin", tags=["Administración"])


# ------------------------------------------------------------------ negocios
@router.get("/negocios", response_model=Pagina[NegocioAdminOut])
def listar_negocios(
    q: str | None = Query(None, max_length=100),
    verificado: bool | None = None,
    ordenar_por: Literal["fecha", "calificacion"] = "fecha",
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    filtros = Filtros(q=q, verificado=verificado, ordenar_por=ordenar_por, page=page, limit=limit)
    items, total = buscar(db, filtros, con_propietario=True)
    return paginar([a_admin(n) for n in items], total, page, limit)


@router.patch("/negocios/{negocio_id}", response_model=NegocioDetalle)
def editar_negocio(
    negocio_id: int,
    datos: NegocioUpdate,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return a_detalle(actualizar_negocio(db, cargar_negocio(db, negocio_id), datos))


@router.delete("/negocios/{negocio_id}", status_code=status.HTTP_204_NO_CONTENT)
def borrar_negocio(negocio_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    eliminar_negocio(db, cargar_negocio(db, negocio_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/negocios/{negocio_id}/verificacion", response_model=NegocioAdminOut)
def cambiar_verificacion(
    negocio_id: int,
    datos: VerificacionIn,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Otorga o quita la Insignia Local Verificada."""
    negocio = cargar_negocio(db, negocio_id)
    negocio.verificado = datos.verificado
    db.commit()
    return a_admin(negocio)


# ------------------------------------------------------------------ usuarios
@router.get("/usuarios", response_model=Pagina[UsuarioAdminOut])
def listar_usuarios(
    q: str | None = Query(None, max_length=100, description="Busca en nombre o correo"),
    rol: Rol | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    base = select(User, BusinessPost.id).outerjoin(BusinessPost, BusinessPost.propietario_id == User.id)
    if q:
        patron = q.strip().lower()
        base = base.where(
            or_(
                func.lower(User.nombre).contains(patron, autoescape=True),
                func.lower(User.email).contains(patron, autoescape=True),
            )
        )
    if rol is not None:
        base = base.where(User.rol == rol)
    total = db.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0
    filas = db.execute(base.order_by(User.id).offset((page - 1) * limit).limit(limit)).all()
    items = [
        UsuarioAdminOut(
            id=u.id,
            nombre=u.nombre,
            email=u.email,
            rol=u.rol,
            fecha_creacion=u.fecha_creacion,
            ultima_actividad=u.ultima_actividad,
            negocio_id=negocio_id,
        )
        for u, negocio_id in filas
    ]
    return paginar(items, total, page, limit)


@router.delete("/usuarios/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT)
def borrar_usuario(usuario_id: int, actor: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Elimina un usuario con su negocio y reseñas.

    Un admin solo puede eliminar usuarios normales; un super_admin también a los admins.
    Nadie puede eliminar al super_admin ni a sí mismo desde aquí.
    """
    objetivo = db.get(User, usuario_id)
    if objetivo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuario no encontrado")
    if objetivo.id == actor.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No puedes eliminar tu propia cuenta desde el panel")
    if objetivo.rol == Rol.super_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "No se puede eliminar al super administrador")
    if objetivo.rol == Rol.admin and actor.rol != Rol.super_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo el super administrador puede eliminar administradores")
    eliminar_usuario(db, objetivo)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------------ etiquetas (las crean solo los admins)
def _validar_nombre_unico(db: Session, nombre: str, ignorar_id: int | None = None) -> None:
    clave = normalizar(nombre)
    for tag in db.scalars(select(Tag)):
        if tag.id != ignorar_id and normalizar(tag.nombre) == clave:
            raise HTTPException(status.HTTP_409_CONFLICT, f"Ya existe una etiqueta llamada '{tag.nombre}'")


def _tag_o_404(db: Session, tag_id: int) -> Tag:
    tag = db.get(Tag, tag_id)
    if tag is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Etiqueta no encontrada")
    return tag


@router.post("/tags", response_model=TagOut, status_code=status.HTTP_201_CREATED)
def crear_tag(datos: TagIn, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    _validar_nombre_unico(db, datos.nombre)
    tag = Tag(nombre=datos.nombre, icono=datos.icono)
    db.add(tag)
    db.commit()
    return tag


@router.put("/tags/{tag_id}", response_model=TagOut)
def actualizar_tag(tag_id: int, datos: TagIn, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    tag = _tag_o_404(db, tag_id)
    _validar_nombre_unico(db, datos.nombre, ignorar_id=tag.id)
    tag.nombre = datos.nombre
    tag.icono = datos.icono
    db.commit()
    refrescar_texto_busqueda(db, list(tag.negocios))  # el nombre de la etiqueta forma parte de la búsqueda
    return tag


@router.delete("/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_tag(tag_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    tag = _tag_o_404(db, tag_id)
    afectados = list(tag.negocios)
    db.delete(tag)
    db.commit()
    refrescar_texto_busqueda(db, afectados)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
