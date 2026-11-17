"""Esquemas Pydantic (entrada y salida de la API)."""
import re
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Generic, Literal, TypeVar
from app.config import get_settings

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator, model_validator

from app.models import Rol

MAX_TAGS_POR_NEGOCIO = 4
MAX_PRECIOS_POR_NEGOCIO = 20


def _texto(min_length: int = 1, max_length: int = 255):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]


def _normalizar_telefono(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip()
    if not valor:
        return None
    limpio = re.sub(r"[\s\-().]", "", valor)
    if not re.fullmatch(r"\+?\d{8,15}", limpio):
        raise ValueError("Teléfono inválido: usa de 8 a 15 dígitos (puede iniciar con +)")
    return limpio


# ---------------------------------------------------------------- genéricos
T = TypeVar("T")


class Pagina(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    limit: int
    pages: int


# ---------------------------------------------------------------- auth / usuarios
class RegistroIn(BaseModel):
    nombre: _texto(2, 100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def _limite_bytes(cls, v: str) -> str:
        if len(v.encode()) > 72:  # límite real de bcrypt
            raise ValueError("La contraseña no puede exceder 72 bytes")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class UsuarioOut(BaseModel):
    id: int
    nombre: str
    email: str
    rol: Rol
    fecha_creacion: datetime
    negocio_id: int | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    usuario: UsuarioOut


# ---------------------------------------------------------------- tags / categorías
class TagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str
    icono: str | None = None


class TagIn(BaseModel):
    nombre: _texto(2, 40)
    icono: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=50)] = None


class CategoriaOut(TagOut):
    total_negocios: int


# ---------------------------------------------------------------- precios / imágenes
class PrecioIn(BaseModel):
    descripcion: _texto(1, 120)
    monto: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    es_principal: bool = False


class PrecioOut(BaseModel):
    id: int
    descripcion: str
    monto: float
    es_principal: bool


def _hacer_absoluta(url: str | None) -> str | None:
    if not url:
        return None
    if url.startswith(("http://", "https://")):
        return url
    base = get_settings().BACKEND_BASE_URL.rstrip("/")
    limpia = url.lstrip("/")
    if not limpia.startswith("media/"):
        limpia = f"media/{limpia}"
    return f"{base}/{limpia}"


class ImagenOut(BaseModel):
    id: int
    url: str
    miniatura_url: str
    orden: int

    @model_validator(mode="after")
    def construir_urls_absolutas(self) -> "ImagenOut":
        self.url = _hacer_absoluta(self.url)
        self.miniatura_url = _hacer_absoluta(self.miniatura_url)
        return self

    @model_validator(mode="after")
    def construir_urls_absolutas(self) -> "ImagenOut":
        base = get_settings().BACKEND_BASE_URL.rstrip("/")
        
        # Transformar url principal si es relativa
        if self.url and not self.url.startswith(("http://", "https://")):
            limpia = self.url.lstrip("/")
            if not limpia.startswith("media/"):
                limpia = f"media/{limpia}"
            self.url = f"{base}/{limpia}"
            
        # Transformar miniatura_url si es relativa
        if self.miniatura_url and not self.miniatura_url.startswith(("http://", "https://")):
            limpia = self.miniatura_url.lstrip("/")
            if not limpia.startswith("media/"):
                limpia = f"media/{limpia}"
            self.miniatura_url = f"{base}/{limpia}"
            
        return self


# ---------------------------------------------------------------- negocios
def _validar_precios(precios: list[PrecioIn] | None) -> None:
    if precios and sum(1 for p in precios if p.es_principal) > 1:
        raise ValueError("Solo un precio puede marcarse como principal")


def _validar_tag_ids(tag_ids: list[int] | None) -> None:
    if tag_ids is not None and len(set(tag_ids)) != len(tag_ids):
        raise ValueError("No repitas etiquetas")


class NegocioCreate(BaseModel):
    nombre_negocio: _texto(2, 120)
    descripcion: _texto(10, 2000)
    direccion: _texto(3, 255)
    municipio: _texto(2, 100)
    estado: _texto(2, 100)
    telefono: str | None = None
    whatsapp: str | None = None
    tag_ids: list[int] = Field(min_length=1, max_length=MAX_TAGS_POR_NEGOCIO)
    precios: list[PrecioIn] = Field(default_factory=list, max_length=MAX_PRECIOS_POR_NEGOCIO)

    _tel = field_validator("telefono", "whatsapp")(lambda cls, v: _normalizar_telefono(v))

    @model_validator(mode="after")
    def _reglas(self):
        if not (self.telefono or self.whatsapp):
            raise ValueError("Indica al menos un medio de contacto: telefono o whatsapp")
        _validar_tag_ids(self.tag_ids)
        _validar_precios(self.precios)
        return self


class NegocioUpdate(BaseModel):
    """Actualización parcial: solo se modifican los campos enviados."""

    nombre_negocio: _texto(2, 120) | None = None
    descripcion: _texto(10, 2000) | None = None
    direccion: _texto(3, 255) | None = None
    municipio: _texto(2, 100) | None = None
    estado: _texto(2, 100) | None = None
    telefono: str | None = None
    whatsapp: str | None = None
    tag_ids: list[int] | None = Field(default=None, min_length=1, max_length=MAX_TAGS_POR_NEGOCIO)
    precios: list[PrecioIn] | None = Field(default=None, max_length=MAX_PRECIOS_POR_NEGOCIO)

    _tel = field_validator("telefono", "whatsapp")(lambda cls, v: _normalizar_telefono(v))

    @model_validator(mode="after")
    def _reglas(self):
        obligatorios = ("nombre_negocio", "descripcion", "direccion", "municipio", "estado", "tag_ids", "precios")
        for campo in obligatorios:
            if campo in self.model_fields_set and getattr(self, campo) is None:
                raise ValueError(f"{campo} no puede ser null")
        _validar_tag_ids(self.tag_ids)
        _validar_precios(self.precios)
        return self


class NegocioCard(BaseModel):
    """Datos para la tarjeta de negocio (listados, home, explorar)."""

    id: int
    nombre_negocio: str
    imagen_url: str | None
    miniatura_url: str | None
    verificado: bool
    tags: list[TagOut]
    direccion: str
    municipio: str
    estado: str
    zona: str
    telefono: str | None
    whatsapp: str | None
    promedio_estrellas: float
    total_resenas: int
    precio: PrecioOut | None


class NegocioDetalle(NegocioCard):
    descripcion: str
    imagenes: list[ImagenOut]
    precios: list[PrecioOut]
    propietario_id: int
    qr_code_url: str | None
    fecha_creacion: datetime
    fecha_actualizacion: datetime


class NegocioAdminOut(NegocioCard):
    propietario_id: int
    propietario_nombre: str
    propietario_email: str
    fecha_creacion: datetime


class VerificacionIn(BaseModel):
    verificado: bool


class HomeOut(BaseModel):
    destacados: list[NegocioCard]
    mejor_calificados: list[NegocioCard]
    ultimos_verificados: list[NegocioCard]


class ZonaOut(BaseModel):
    zona: str
    municipio: str
    estado: str
    total_negocios: int


# ---------------------------------------------------------------- reseñas
class ResenaIn(BaseModel):
    estrellas: int = Field(ge=1, le=5)
    comentario: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=1000)] = None


class ResenaUpdate(BaseModel):
    estrellas: int | None = Field(default=None, ge=1, le=5)
    comentario: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=1000)] = None

    @model_validator(mode="after")
    def _algo_que_cambiar(self):
        if not self.model_fields_set:
            raise ValueError("Envía estrellas o comentario")
        if "estrellas" in self.model_fields_set and self.estrellas is None:
            raise ValueError("estrellas no puede ser null")
        return self


class ResenaOut(BaseModel):
    id: int
    business_id: int
    user_id: int
    autor_nombre: str
    estrellas: int
    comentario: str | None
    fecha_creacion: datetime


# ---------------------------------------------------------------- administración
class UsuarioAdminOut(BaseModel):
    id: int
    nombre: str
    email: str
    rol: Rol
    fecha_creacion: datetime
    ultima_actividad: date | None
    negocio_id: int | None


class CambioRolIn(BaseModel):
    rol: Literal["usuario", "admin"]


class MetricasOut(BaseModel):
    total_usuarios: int
    total_negocios: int
    negocios_verificados: int
    total_resenas: int
    usuarios_activos_hoy: int
    usuarios_activos_7_dias: int
    usuarios_activos_30_dias: int


class PuntoActividad(BaseModel):
    inicio: date
    usuarios_activos: int


class ActividadOut(BaseModel):
    periodo: Literal["dia", "semana"]
    puntos: list[PuntoActividad]
