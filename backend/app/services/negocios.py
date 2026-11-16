"""Lógica de negocio: crear/editar/eliminar publicaciones, calificaciones y borrado de usuarios."""
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models import BusinessPost, Precio, Review, Tag, User, utcnow
from app.schemas import NegocioCreate, NegocioUpdate, PrecioIn
from app.services.imagenes import eliminar_archivo, eliminar_archivos_negocio
from app.services.qr import generar_qr
from app.services.texto import clave_zona, normalizar


def cargar_negocio(db: Session, negocio_id: int) -> BusinessPost:
    negocio = db.scalars(
        select(BusinessPost)
        .where(BusinessPost.id == negocio_id)
        .options(
            selectinload(BusinessPost.tags),
            selectinload(BusinessPost.precios),
            selectinload(BusinessPost.imagenes),
        )
    ).first()
    if negocio is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Negocio no encontrado")
    return negocio


def construir_texto_busqueda(n: BusinessPost) -> str:
    partes = [n.nombre_negocio, n.descripcion, n.direccion, n.municipio, n.estado]
    partes += [t.nombre for t in n.tags]
    partes += [p.descripcion for p in n.precios]
    return normalizar(" ".join(partes))


def obtener_tags(db: Session, tag_ids: list[int]) -> list[Tag]:
    tags = list(db.scalars(select(Tag).where(Tag.id.in_(tag_ids))))
    faltantes = set(tag_ids) - {t.id for t in tags}
    if faltantes:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, f"Etiquetas inexistentes: {sorted(faltantes)}"
        )
    return tags


def _precios(datos: list[PrecioIn]) -> list[Precio]:
    return [Precio(descripcion=p.descripcion, monto=p.monto, es_principal=p.es_principal) for p in datos]


def crear_negocio(db: Session, usuario: User, datos: NegocioCreate) -> BusinessPost:
    ya_tiene = db.scalar(select(BusinessPost.id).where(BusinessPost.propietario_id == usuario.id))
    if ya_tiene:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya tienes un negocio publicado (solo se permite uno por usuario)")

    negocio = BusinessPost(
        propietario_id=usuario.id,
        nombre_negocio=datos.nombre_negocio,
        descripcion=datos.descripcion,
        direccion=datos.direccion,
        municipio=datos.municipio,
        estado=datos.estado,
        zona_clave=clave_zona(datos.municipio, datos.estado),
        telefono=datos.telefono,
        whatsapp=datos.whatsapp,
    )
    negocio.tags = obtener_tags(db, datos.tag_ids)
    negocio.precios = _precios(datos.precios)
    negocio.texto_busqueda = construir_texto_busqueda(negocio)
    db.add(negocio)
    try:
        db.flush()  # asigna el id necesario para el QR
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya tienes un negocio publicado (solo se permite uno por usuario)")

    try:
        negocio.qr_code_path = generar_qr(negocio.id)
        db.commit()
    except Exception:
        db.rollback()
        eliminar_archivo(f"qr/negocio-{negocio.id}.png")
        raise
    db.refresh(negocio)
    return negocio


def actualizar_negocio(db: Session, negocio: BusinessPost, datos: NegocioUpdate) -> BusinessPost:
    campos = datos.model_dump(exclude_unset=True)
    tag_ids = campos.pop("tag_ids", None)
    campos.pop("precios", None)
    precios = datos.precios  # objetos validados (model_dump omitiría es_principal si no se envió)

    for nombre, valor in campos.items():
        setattr(negocio, nombre, valor)
    if not (negocio.telefono or negocio.whatsapp):
        db.rollback()
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "El negocio debe conservar al menos un medio de contacto"
        )
    if "municipio" in campos or "estado" in campos:
        negocio.zona_clave = clave_zona(negocio.municipio, negocio.estado)
    if tag_ids is not None:
        negocio.tags = obtener_tags(db, tag_ids)
    if precios is not None:
        negocio.precios = _precios(precios)

    negocio.texto_busqueda = construir_texto_busqueda(negocio)
    negocio.fecha_actualizacion = utcnow()
    negocio.qr_code_path = generar_qr(negocio.id)  # se regenera al actualizar
    db.commit()
    db.refresh(negocio)
    return negocio


def eliminar_negocio(db: Session, negocio: BusinessPost) -> None:
    negocio_id = negocio.id
    db.delete(negocio)
    db.commit()
    eliminar_archivos_negocio(negocio_id)


def recalcular_calificacion(db: Session, negocio: BusinessPost) -> None:
    promedio, total = db.execute(
        select(func.avg(Review.estrellas), func.count(Review.id)).where(Review.business_id == negocio.id)
    ).one()
    negocio.promedio_estrellas = round(float(promedio), 2) if total else 0.0
    negocio.total_resenas = total


def eliminar_usuario(db: Session, usuario: User) -> None:
    """Elimina al usuario con su negocio y reseñas, y recalcula los promedios afectados."""
    negocio_propio_id = usuario.negocio.id if usuario.negocio else None
    negocios_reseñados = set(db.scalars(select(Review.business_id).where(Review.user_id == usuario.id)))

    db.delete(usuario)
    db.flush()
    for negocio_id in negocios_reseñados:
        negocio = db.get(BusinessPost, negocio_id)
        if negocio is not None:
            recalcular_calificacion(db, negocio)
    db.commit()

    if negocio_propio_id is not None:
        eliminar_archivos_negocio(negocio_propio_id)


def refrescar_texto_busqueda(db: Session, negocios: list[BusinessPost]) -> None:
    for negocio in negocios:
        db.refresh(negocio)
        negocio.texto_busqueda = construir_texto_busqueda(negocio)
    db.commit()
