"""Dependencias de FastAPI: autenticación JWT y control de acceso por rol (RBAC)."""
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Rol, User
from app.security import decodificar_token
from app.services.actividad import registrar_actividad

bearer = HTTPBearer(auto_error=False, description="Token JWT obtenido en /api/auth/login")


def get_current_user(
    credenciales: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    no_autenticado = HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "No autenticado o sesión expirada",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credenciales is None:
        raise no_autenticado
    user_id = decodificar_token(credenciales.credentials)
    if user_id is None:
        raise no_autenticado
    # Se consulta el usuario en cada petición: si lo eliminaron o cambió su rol, aplica de inmediato.
    user = db.get(User, user_id)
    if user is None:
        raise no_autenticado
    registrar_actividad(db, user)
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.rol not in (Rol.admin, Rol.super_admin):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Se requieren permisos de administrador")
    return user


def require_super_admin(user: User = Depends(get_current_user)) -> User:
    if user.rol != Rol.super_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Se requieren permisos de super administrador")
    return user
