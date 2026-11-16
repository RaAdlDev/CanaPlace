"""Motor de búsqueda de negocios (compartido por /explore, /posts, /categories y /admin)."""
from dataclasses import dataclass, field

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.models import BusinessPost, Tag
from app.services.texto import normalizar

MAX_PALABRAS = 8


@dataclass
class Filtros:
    q: str | None = None
    tag_ids: list[int] = field(default_factory=list)
    zona_clave: str | None = None
    solo_zona: bool = True
    verificado: bool | None = None
    ordenar_por: str = "fecha"  # calificacion | fecha | cercania
    page: int = 1
    limit: int = 12


def buscar(db: Session, f: Filtros, con_propietario: bool = False) -> tuple[list[BusinessPost], int]:
    stmt = select(BusinessPost)

    if f.q:
        # Cada palabra debe aparecer (sin importar acentos ni mayúsculas) en el texto del negocio.
        for palabra in normalizar(f.q).split()[:MAX_PALABRAS]:
            stmt = stmt.where(BusinessPost.texto_busqueda.contains(palabra, autoescape=True))
    if f.tag_ids:  # coincide con CUALQUIERA de las etiquetas elegidas
        stmt = stmt.where(BusinessPost.tags.any(Tag.id.in_(f.tag_ids)))
    if f.zona_clave and f.solo_zona:
        stmt = stmt.where(BusinessPost.zona_clave == f.zona_clave)
    if f.verificado is not None:
        stmt = stmt.where(BusinessPost.verificado == f.verificado)

    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0

    calificacion = (
        BusinessPost.promedio_estrellas.desc(),
        BusinessPost.total_resenas.desc(),
        BusinessPost.id.desc(),
    )
    if f.ordenar_por == "calificacion":
        orden = calificacion
    elif f.ordenar_por == "cercania" and f.zona_clave:
        # Misma zona (municipio + estado) primero; dentro de cada grupo, mejor calificados.
        orden = (case((BusinessPost.zona_clave == f.zona_clave, 0), else_=1), *calificacion)
    else:
        orden = (BusinessPost.fecha_creacion.desc(), BusinessPost.id.desc())

    opciones = [
        selectinload(BusinessPost.tags),
        selectinload(BusinessPost.precios),
        selectinload(BusinessPost.imagenes),
    ]
    if con_propietario:
        opciones.append(selectinload(BusinessPost.propietario))

    items = db.scalars(
        stmt.options(*opciones).order_by(*orden).offset((f.page - 1) * f.limit).limit(f.limit)
    ).all()
    return list(items), total


def paginar(items: list, total: int, page: int, limit: int) -> dict:
    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "pages": (total + limit - 1) // limit if total else 0,
    }
