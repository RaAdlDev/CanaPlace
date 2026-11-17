"""Configuración de la aplicación, leída desde variables de entorno / .env."""
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    DATABASE_URL: str
    SECRET_KEY: str = Field(min_length=32)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24
    BCRYPT_ROUNDS: int = 12

    # Archivos subidos (imágenes comprimidas y códigos QR). En Docker es un volumen.
    MEDIA_DIR: str = "./media"
    MAX_UPLOAD_MB: float = 8
    MAX_IMAGENES_POR_NEGOCIO: int = 8
    IMAGEN_MAX_ANCHO: int = 1200
    MINIATURA_ANCHO: int = 400
    IMAGEN_CALIDAD: int = 80

    # URL pública del frontend (para los códigos QR que escanean los clientes)
    PUBLIC_BASE_URL: str = "https://canaplace.up.railway.app"
    
    # URL pública del backend (para servir imágenes y recursos estáticos de forma absoluta)
    BACKEND_BASE_URL: str = "https://canaplacedev.up.railway.app"

    # Orígenes permitidos por CORS, separados por coma
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return int(self.MAX_UPLOAD_MB * 1024 * 1024)


@lru_cache
def get_settings() -> Settings:
    return Settings()