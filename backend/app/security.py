"""Hash de contraseñas (bcrypt) y tokens JWT."""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.config import get_settings

ALGORITMO = "HS256"


def hash_password(password: str) -> str:
    rondas = get_settings().BCRYPT_ROUNDS
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=rondas)).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


# Hash de relleno: se verifica contra él cuando el email no existe, para que
# el tiempo de respuesta no revele qué correos están registrados.
_HASH_RELLENO = hash_password("relleno-para-igualar-tiempos")


def verificar_contra_relleno(password: str) -> None:
    verify_password(password, _HASH_RELLENO)


def crear_token(user_id: int) -> str:
    settings = get_settings()
    ahora = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": ahora,
        "exp": ahora + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITMO)


def decodificar_token(token: str) -> int | None:
    """Devuelve el id de usuario o None si el token es inválido o expiró."""
    try:
        payload = jwt.decode(
            token, get_settings().SECRET_KEY, algorithms=[ALGORITMO], options={"require": ["exp", "sub"]}
        )
        return int(payload["sub"])
    except (jwt.PyJWTError, ValueError, KeyError):
        return None
