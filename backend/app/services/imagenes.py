"""Pipeline de imágenes: valida, corrige orientación, redimensiona y comprime a WebP.

Las imágenes se guardan en MEDIA_DIR (un volumen en Docker). Siempre se re-codifican,
lo que además elimina metadatos EXIF (por ejemplo, la ubicación GPS de la foto).
"""
import io
import shutil
import uuid
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError
import logging

logger = logging.getLogger(__name__)

from app.config import get_settings

FORMATOS_PERMITIDOS = {"JPEG", "PNG", "WEBP"}
MAX_PIXELES = 60_000_000


class ImagenInvalida(Exception):
    """El archivo no es una imagen válida o es demasiado grande en píxeles."""


class FormatoNoSoportado(Exception):
    """Es una imagen, pero en un formato no permitido."""

def media_root() -> Path:
    configured_path = Path(get_settings().MEDIA_DIR).resolve()
    try:
        configured_path.mkdir(parents=True, exist_ok=True)
        # Prueba rápida de escritura para validar permisos en el volumen
        test_file = configured_path / ".write_test"
        test_file.touch(exist_ok=True)
        test_file.unlink(missing_ok=True)
        logger.info(f"Usando volumen persistente en: {configured_path}")
        return configured_path
    except (PermissionError, OSError) as e:
        logger.error(f"¡ERROR CRÍTICO! No se pudo escribir en el volumen {configured_path}: {e}")
        raise RuntimeError(f"El volumen persistente no tiene permisos de escritura: {e}") from e

def _redimensionar(img: Image.Image, ancho_max: int) -> Image.Image:
    if img.width <= ancho_max:
        return img.copy()
    alto = max(1, round(img.height * ancho_max / img.width))
    return img.resize((ancho_max, alto), Image.Resampling.LANCZOS)


def _a_webp(img: Image.Image) -> bytes:
    buffer = io.BytesIO()
    img.save(buffer, format="WEBP", quality=get_settings().IMAGEN_CALIDAD, method=4)
    return buffer.getvalue()


def procesar_imagen(datos: bytes) -> tuple[bytes, bytes]:
    """Devuelve (imagen_principal_webp, miniatura_webp)."""
    settings = get_settings()
    try:
        img = Image.open(io.BytesIO(datos))
        formato = img.format
        if formato not in FORMATOS_PERMITIDOS:
            raise FormatoNoSoportado(formato or "desconocido")
        if img.width * img.height > MAX_PIXELES:
            raise ImagenInvalida("La imagen tiene demasiados píxeles")
        img.load()  # fuerza la decodificación completa: detecta archivos truncados
        img = ImageOps.exif_transpose(img)
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ImagenInvalida("El archivo no es una imagen válida") from exc

    if img.mode not in ("RGB", "RGBA"):
        tiene_alfa = "A" in img.mode or "transparency" in img.info
        img = img.convert("RGBA" if tiene_alfa else "RGB")

    principal = _redimensionar(img, settings.IMAGEN_MAX_ANCHO)
    miniatura = _redimensionar(principal, settings.MINIATURA_ANCHO)
    return _a_webp(principal), _a_webp(miniatura)


def guardar_imagenes(negocio_id: int, procesadas: list[tuple[bytes, bytes]]) -> list[tuple[str, str]]:
    """Escribe los archivos y devuelve las rutas relativas a MEDIA_DIR."""
    relativa = Path("negocios") / str(negocio_id)
    carpeta = media_root() / relativa
    carpeta.mkdir(parents=True, exist_ok=True)
    rutas = []
    for principal, miniatura in procesadas:
        nombre = uuid.uuid4().hex
        (carpeta / f"{nombre}.webp").write_bytes(principal)
        (carpeta / f"{nombre}_thumb.webp").write_bytes(miniatura)
        rutas.append((str(relativa / f"{nombre}.webp"), str(relativa / f"{nombre}_thumb.webp")))
    return rutas


def eliminar_archivo(ruta_relativa: str | None) -> None:
    if not ruta_relativa:
        return
    raiz = media_root()
    objetivo = (raiz / ruta_relativa).resolve()
    if raiz in objetivo.parents:  # nunca borrar fuera de MEDIA_DIR
        objetivo.unlink(missing_ok=True)


def eliminar_archivos_negocio(negocio_id: int) -> None:
    shutil.rmtree(media_root() / "negocios" / str(negocio_id), ignore_errors=True)
    eliminar_archivo(f"qr/negocio-{negocio_id}.png")
