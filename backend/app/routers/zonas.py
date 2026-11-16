from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import BusinessPost
from app.schemas import ZonaOut

router = APIRouter(prefix="/api/zonas", tags=["Zonas"])


@router.get("/", response_model=list[ZonaOut])
def listar_zonas(db: Session = Depends(get_db)):
    """Municipios/estados con negocios registrados (alimenta el selector de zona)."""
    municipio = func.min(BusinessPost.municipio)
    estado = func.min(BusinessPost.estado)
    filas = db.execute(
        select(municipio, estado, func.count(BusinessPost.id))
        .group_by(BusinessPost.zona_clave)
        .order_by(estado, municipio)
    ).all()
    return [ZonaOut(zona=f"{m}, {e}", municipio=m, estado=e, total_negocios=n) for m, e, n in filas]
