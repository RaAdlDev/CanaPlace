from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.deps import get_current_user
from app.models import BusinessPost, Review, Rol, User
from app.schemas import Pagina, ResenaIn, ResenaOut, ResenaUpdate
from app.services.busqueda import paginar
from app.services.negocios import recalcular_calificacion

router = APIRouter(prefix="/api", tags=["Reseñas"])


def _a_out(r: Review) -> ResenaOut:
    return ResenaOut(
        id=r.id,
        business_id=r.business_id,
        user_id=r.user_id,
        autor_nombre=r.usuario.nombre,
        estrellas=r.estrellas,
        comentario=r.comentario,
        fecha_creacion=r.fecha_creacion,
    )


def _negocio_o_404(db: Session, negocio_id: int) -> BusinessPost:
    negocio = db.get(BusinessPost, negocio_id)
    if negocio is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Negocio no encontrado")
    return negocio


def _resena_o_404(db: Session, resena_id: int) -> Review:
    resena = db.scalars(select(Review).where(Review.id == resena_id).options(selectinload(Review.usuario))).first()
    if resena is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reseña no encontrada")
    return resena


@router.get("/posts/{negocio_id}/resenas", response_model=Pagina[ResenaOut])
def listar_resenas(
    negocio_id: int,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    _negocio_o_404(db, negocio_id)
    total = db.scalar(select(func.count(Review.id)).where(Review.business_id == negocio_id)) or 0
    filas = db.scalars(
        select(Review)
        .where(Review.business_id == negocio_id)
        .options(selectinload(Review.usuario))
        .order_by(Review.fecha_creacion.desc(), Review.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    ).all()
    return paginar([_a_out(r) for r in filas], total, page, limit)


@router.get("/posts/{negocio_id}/resenas/mia", response_model=ResenaOut | None)
def mi_resena(negocio_id: int, usuario: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """La reseña del usuario autenticado sobre este negocio, o `null` si aún no lo calificó."""
    _negocio_o_404(db, negocio_id)
    resena = db.scalars(
        select(Review)
        .where(Review.business_id == negocio_id, Review.user_id == usuario.id)
        .options(selectinload(Review.usuario))
    ).first()
    return _a_out(resena) if resena else None


@router.post("/posts/{negocio_id}/resenas", response_model=ResenaOut, status_code=status.HTTP_201_CREATED)
def crear_resena(
    negocio_id: int,
    datos: ResenaIn,
    usuario: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    negocio = _negocio_o_404(db, negocio_id)
    if negocio.propietario_id == usuario.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "No puedes calificar tu propio negocio")
    if db.scalar(select(Review.id).where(Review.business_id == negocio_id, Review.user_id == usuario.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya calificaste este negocio; edita tu reseña existente")

    resena = Review(business_id=negocio_id, user_id=usuario.id, estrellas=datos.estrellas, comentario=datos.comentario)
    db.add(resena)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya calificaste este negocio; edita tu reseña existente")
    recalcular_calificacion(db, negocio)
    db.commit()
    db.refresh(resena)
    return _a_out(resena)


@router.patch("/resenas/{resena_id}", response_model=ResenaOut)
def editar_resena(
    resena_id: int,
    datos: ResenaUpdate,
    usuario: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resena = _resena_o_404(db, resena_id)
    if resena.user_id != usuario.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo el autor puede editar su reseña")
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        setattr(resena, campo, valor)
    db.flush()
    recalcular_calificacion(db, db.get(BusinessPost, resena.business_id))
    db.commit()
    return _a_out(resena)


@router.delete("/resenas/{resena_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_resena(resena_id: int, usuario: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """La puede eliminar su autor o un administrador (moderación)."""
    resena = _resena_o_404(db, resena_id)
    es_admin = usuario.rol in (Rol.admin, Rol.super_admin)
    if resena.user_id != usuario.id and not es_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "No puedes eliminar la reseña de otro usuario")
    negocio = db.get(BusinessPost, resena.business_id)
    db.delete(resena)
    db.flush()
    recalcular_calificacion(db, negocio)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
