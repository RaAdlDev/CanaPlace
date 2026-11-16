from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Tag, business_tags
from app.routers.params import parametros_busqueda
from app.schemas import CategoriaOut, NegocioCard, Pagina
from app.serializers import a_card
from app.services.busqueda import Filtros, buscar, paginar

router = APIRouter(prefix="/api/categories", tags=["Categorías"])


def conteo_por_tag(db: Session, solo_con_negocios: bool = False) -> list[CategoriaOut]:
    total = func.count(business_tags.c.business_id)
    stmt = (
        select(Tag, total)
        .outerjoin(business_tags, business_tags.c.tag_id == Tag.id)
        .group_by(Tag.id)
        .order_by(total.desc(), Tag.nombre)
    )
    if solo_con_negocios:
        stmt = stmt.having(total > 0)
    return [
        CategoriaOut(id=t.id, nombre=t.nombre, icono=t.icono, total_negocios=n) for t, n in db.execute(stmt).all()
    ]


@router.get("/", response_model=list[CategoriaOut])
def listar_categorias(
    solo_con_negocios: bool = Query(False, description="Oculta las categorías sin negocios"),
    db: Session = Depends(get_db),
):
    """Etiquetas/categorías con el conteo de negocios de cada una."""
    return conteo_por_tag(db, solo_con_negocios)


@router.get("/{tag_id}/posts", response_model=Pagina[NegocioCard])
def negocios_de_categoria(
    tag_id: int,
    filtros: Filtros = Depends(parametros_busqueda),
    db: Session = Depends(get_db),
):
    """Negocios de una categoría, paginados (acepta también q, zona y ordenar_por)."""
    if db.get(Tag, tag_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categoría no encontrada")
    filtros.tag_ids = [tag_id]
    items, total = buscar(db, filtros)
    return paginar([a_card(n) for n in items], total, filtros.page, filtros.limit)
