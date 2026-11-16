from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user
from app.models import BusinessPost, ImagenNegocio, User, business_tags
from app.routers.params import parametros_busqueda
from app.schemas import NegocioCard, NegocioCreate, NegocioDetalle, NegocioUpdate, Pagina
from app.serializers import a_card, a_detalle
from app.services.busqueda import Filtros, buscar, paginar
from app.services.imagenes import (
    FormatoNoSoportado,
    ImagenInvalida,
    eliminar_archivo,
    guardar_imagenes,
    media_root,
    procesar_imagen,
)
from app.services.negocios import actualizar_negocio, cargar_negocio, crear_negocio, eliminar_negocio
from app.services.qr import generar_qr

router = APIRouter(prefix="/api/posts", tags=["Publicaciones"])


def negocio_del_usuario(db: Session, negocio_id: int, usuario: User) -> BusinessPost:
    """Carga el negocio y exige que el usuario sea su propietario (404 / 403)."""
    negocio = cargar_negocio(db, negocio_id)
    if negocio.propietario_id != usuario.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo el propietario puede modificar este negocio")
    return negocio


@router.get("/", response_model=Pagina[NegocioCard])
def listar(filtros: Filtros = Depends(parametros_busqueda), db: Session = Depends(get_db)):
    """Listado con búsqueda avanzada, filtros por etiquetas/zona y paginación."""
    items, total = buscar(db, filtros)
    return paginar([a_card(n) for n in items], total, filtros.page, filtros.limit)


@router.post("/", response_model=NegocioDetalle, status_code=status.HTTP_201_CREATED)
def crear(datos: NegocioCreate, usuario: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Publica el negocio del usuario (máximo uno por usuario). Genera el QR automáticamente."""
    return a_detalle(crear_negocio(db, usuario, datos))


@router.get("/me", response_model=NegocioDetalle)
def mi_negocio(usuario: User = Depends(get_current_user), db: Session = Depends(get_db)):
    negocio_id = db.scalar(select(BusinessPost.id).where(BusinessPost.propietario_id == usuario.id))
    if negocio_id is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aún no has publicado tu negocio")
    return a_detalle(cargar_negocio(db, negocio_id))


@router.get("/{negocio_id}", response_model=NegocioDetalle)
def detalle(negocio_id: int, db: Session = Depends(get_db)):
    return a_detalle(cargar_negocio(db, negocio_id))


@router.patch("/{negocio_id}", response_model=NegocioDetalle)
def actualizar(
    negocio_id: int,
    datos: NegocioUpdate,
    usuario: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    negocio = negocio_del_usuario(db, negocio_id, usuario)
    return a_detalle(actualizar_negocio(db, negocio, datos))


@router.delete("/{negocio_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar(negocio_id: int, usuario: User = Depends(get_current_user), db: Session = Depends(get_db)):
    negocio = negocio_del_usuario(db, negocio_id, usuario)
    eliminar_negocio(db, negocio)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------------ imágenes
@router.post("/{negocio_id}/imagenes", response_model=NegocioDetalle, status_code=status.HTTP_201_CREATED)
def subir_imagenes(
    negocio_id: int,
    archivos: list[UploadFile] = File(..., description="Una o más imágenes (JPEG, PNG o WebP)"),
    usuario: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Sube imágenes (multipart/form-data, campo `archivos`). Se redimensionan (máx. 1200 px) y comprimen a WebP."""
    settings = get_settings()
    negocio = negocio_del_usuario(db, negocio_id, usuario)

    if len(negocio.imagenes) + len(archivos) > settings.MAX_IMAGENES_POR_NEGOCIO:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Máximo {settings.MAX_IMAGENES_POR_NEGOCIO} imágenes por negocio",
        )

    # Se procesan todas antes de guardar nada: si una falla, no se guarda ninguna.
    procesadas = []
    for archivo in archivos:
        datos = archivo.file.read(settings.max_upload_bytes + 1)
        if len(datos) > settings.max_upload_bytes:
            raise HTTPException(
                status.HTTP_413_CONTENT_TOO_LARGE,
                f"'{archivo.filename}' excede el tamaño máximo de {settings.MAX_UPLOAD_MB:g} MB",
            )
        try:
            procesadas.append(procesar_imagen(datos))
        except FormatoNoSoportado as exc:
            raise HTTPException(
                status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                f"Formato no soportado ({exc}). Usa JPEG, PNG o WebP",
            )
        except ImagenInvalida as exc:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, f"'{archivo.filename}': {exc}")

    rutas = guardar_imagenes(negocio.id, procesadas)
    siguiente_orden = max((i.orden for i in negocio.imagenes), default=-1) + 1
    for posicion, (ruta, miniatura) in enumerate(rutas):
        negocio.imagenes.append(
            ImagenNegocio(ruta=ruta, ruta_miniatura=miniatura, orden=siguiente_orden + posicion)
        )
    try:
        db.commit()
    except Exception:
        db.rollback()
        for ruta, miniatura in rutas:
            eliminar_archivo(ruta)
            eliminar_archivo(miniatura)
        raise
    db.refresh(negocio)
    return a_detalle(negocio)


@router.delete("/{negocio_id}/imagenes/{imagen_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_imagen(
    negocio_id: int,
    imagen_id: int,
    usuario: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    negocio = negocio_del_usuario(db, negocio_id, usuario)
    imagen = next((i for i in negocio.imagenes if i.id == imagen_id), None)
    if imagen is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Imagen no encontrada")
    ruta, miniatura = imagen.ruta, imagen.ruta_miniatura
    negocio.imagenes.remove(imagen)
    db.commit()
    eliminar_archivo(ruta)
    eliminar_archivo(miniatura)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------------ QR
@router.get("/{negocio_id}/qr", response_class=FileResponse, responses={200: {"content": {"image/png": {}}}})
def codigo_qr(
    negocio_id: int,
    descargar: bool = Query(False, description="True fuerza la descarga del archivo"),
    db: Session = Depends(get_db),
):
    """PNG del código QR del negocio (listo para imprimir)."""
    negocio = cargar_negocio(db, negocio_id)
    archivo = media_root() / negocio.qr_code_path if negocio.qr_code_path else None
    if archivo is None or not archivo.exists():  # se regenera si falta
        negocio.qr_code_path = generar_qr(negocio.id)
        db.commit()
        archivo = media_root() / negocio.qr_code_path
    return FileResponse(
        archivo,
        media_type="image/png",
        filename=f"qr-canaplace-{negocio.id}.png",
        content_disposition_type="attachment" if descargar else "inline",
    )


# ------------------------------------------------------------------ relacionados
@router.get("/{negocio_id}/relacionados", response_model=list[NegocioCard])
def relacionados(negocio_id: int, limit: int = Query(6, ge=1, le=20), db: Session = Depends(get_db)):
    """Negocios similares: los que comparten más etiquetas (a igualdad, misma zona y mejor calificados)."""
    negocio = cargar_negocio(db, negocio_id)
    tag_ids = [t.id for t in negocio.tags]
    if not tag_ids:
        return []
    compartidos = func.count(business_tags.c.tag_id)
    stmt = (
        select(BusinessPost)
        .join(business_tags, business_tags.c.business_id == BusinessPost.id)
        .where(business_tags.c.tag_id.in_(tag_ids), BusinessPost.id != negocio.id)
        .group_by(BusinessPost.id)
        .order_by(
            compartidos.desc(),
            case((BusinessPost.zona_clave == negocio.zona_clave, 0), else_=1),
            BusinessPost.verificado.desc(),
            BusinessPost.promedio_estrellas.desc(),
            BusinessPost.id.desc(),
        )
        .limit(limit)
        .options(
            selectinload(BusinessPost.tags),
            selectinload(BusinessPost.precios),
            selectinload(BusinessPost.imagenes),
        )
    )
    return [a_card(n) for n in db.scalars(stmt)]
