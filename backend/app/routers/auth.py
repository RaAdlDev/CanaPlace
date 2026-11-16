from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Rol, User
from app.schemas import LoginIn, RegistroIn, TokenOut, UsuarioOut
from app.security import crear_token, hash_password, verificar_contra_relleno, verify_password
from app.serializers import a_usuario
from app.services.actividad import registrar_actividad

router = APIRouter(prefix="/api/auth", tags=["Autenticación"])


@router.post("/registro", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def registro(datos: RegistroIn, db: Session = Depends(get_db)):
    """Registra un usuario. El PRIMER usuario registrado recibe el rol `super_admin`."""
    email = datos.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una cuenta con ese correo")

    hay_usuarios = (db.scalar(select(func.count(User.id))) or 0) > 0
    rol = Rol.usuario if hay_usuarios else Rol.super_admin
    password_hash = hash_password(datos.password)

    while True:
        usuario = User(nombre=datos.nombre, email=email, password_hash=password_hash, rol=rol)
        db.add(usuario)
        try:
            db.commit()
            break
        except IntegrityError:
            db.rollback()
            if db.scalar(select(User.id).where(User.email == email)):
                raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una cuenta con ese correo")
            if rol == Rol.super_admin:
                # Otro registro simultáneo ganó el puesto de super_admin: este queda como usuario.
                rol = Rol.usuario
                continue
            raise

    registrar_actividad(db, usuario)
    return TokenOut(access_token=crear_token(usuario.id), usuario=a_usuario(usuario))


@router.post("/login", response_model=TokenOut)
def login(datos: LoginIn, db: Session = Depends(get_db)):
    usuario = db.scalar(select(User).where(User.email == datos.email.lower()))
    if usuario is None:
        verificar_contra_relleno(datos.password)
    if usuario is None or not verify_password(datos.password, usuario.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o contraseña incorrectos")
    registrar_actividad(db, usuario)
    return TokenOut(access_token=crear_token(usuario.id), usuario=a_usuario(usuario))


@router.get("/me", response_model=UsuarioOut)
def me(usuario: User = Depends(get_current_user)):
    return a_usuario(usuario)
