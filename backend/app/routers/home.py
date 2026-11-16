from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import BusinessPost
from app.schemas import HomeOut
from app.serializers import a_card

router = APIRouter(prefix="/api/home", tags=["Inicio"])


@router.get("/", response_model=HomeOut)
def inicio(limit: int = Query(8, ge=1, le=20), db: Session = Depends(get_db)):
    """Payload consolidado de la página principal."""
    opciones = (
        selectinload(BusinessPost.tags),
        selectinload(BusinessPost.precios),
        selectinload(BusinessPost.imagenes),
    )

    def consulta(*condiciones, orden):
        stmt = select(BusinessPost).where(*condiciones).options(*opciones).order_by(*orden).limit(limit)
        return [a_card(n) for n in db.scalars(stmt)]

    destacados = consulta(
        BusinessPost.verificado.is_(True),
        orden=(
            BusinessPost.promedio_estrellas.desc(),
            BusinessPost.total_resenas.desc(),
            BusinessPost.id.desc(),
        ),
    )
    mejor_calificados = consulta(
        BusinessPost.promedio_estrellas >= 4,
        BusinessPost.total_resenas >= 1,
        orden=(
            BusinessPost.promedio_estrellas.desc(),
            BusinessPost.total_resenas.desc(),
            BusinessPost.id.desc(),
        ),
    )
    ultimos_verificados = consulta(
        BusinessPost.verificado.is_(True),
        orden=(BusinessPost.fecha_creacion.desc(), BusinessPost.id.desc()),
    )
    return HomeOut(
        destacados=destacados, mejor_calificados=mejor_calificados, ultimos_verificados=ultimos_verificados
    )
