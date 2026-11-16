"""Registro de actividad diaria de usuarios (a lo más una escritura por usuario por día)."""
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import ActividadDiaria, User


def hoy_utc():
    return datetime.now(timezone.utc).date()


def registrar_actividad(db: Session, user: User) -> None:
    hoy = hoy_utc()
    if user.ultima_actividad == hoy:
        return
    user.ultima_actividad = hoy
    db.add(ActividadDiaria(user_id=user.id, fecha=hoy))
    try:
        db.commit()
    except IntegrityError:
        # Otra petición concurrente ya registró hoy: solo falta alinear ultima_actividad.
        db.rollback()
        user.ultima_actividad = hoy
        db.commit()
