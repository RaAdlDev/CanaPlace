"""Generador automático de códigos QR hacia el perfil público del negocio."""
import qrcode
from qrcode.constants import ERROR_CORRECT_M

from app.config import get_settings
from app.services.imagenes import media_root


def url_publica_negocio(negocio_id: int) -> str:
    return f"{get_settings().PUBLIC_BASE_URL.rstrip('/')}/negocio/{negocio_id}"


def generar_qr(negocio_id: int) -> str:
    """Genera el PNG y devuelve su ruta relativa a MEDIA_DIR."""
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=12, border=4)
    qr.add_data(url_publica_negocio(negocio_id))
    qr.make(fit=True)
    imagen = qr.make_image(fill_color="black", back_color="white")

    relativa = f"qr/negocio-{negocio_id}.png"
    destino = media_root() / relativa
    destino.parent.mkdir(parents=True, exist_ok=True)
    imagen.save(destino)
    return relativa
