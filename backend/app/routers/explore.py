from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers.params import parametros_busqueda
from app.schemas import NegocioCard, Pagina
from app.serializers import a_card
from app.services.busqueda import Filtros, buscar, paginar

router = APIRouter(prefix="/api/explore", tags=["Exploración"])


@router.get("/", response_model=Pagina[NegocioCard])
def explorar(filtros: Filtros = Depends(parametros_busqueda), db: Session = Depends(get_db)):
    """Motor de búsqueda: q, tag (múltiple), zona, ordenar_por, page y limit."""
    items, total = buscar(db, filtros)
    return paginar([a_card(n) for n in items], total, filtros.page, filtros.limit)
