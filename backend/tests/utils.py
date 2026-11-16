"""Utilidades compartidas por los tests."""
import io

from PIL import Image


def imagen_bytes(ancho=800, alto=600, formato="JPEG", modo="RGB", exif_orientacion=None) -> bytes:
    """Genera una imagen de prueba (degradados, rápido incluso en tamaños grandes)."""
    vertical = Image.linear_gradient("L").resize((ancho, alto))
    horizontal = vertical.transpose(Image.Transpose.ROTATE_90).resize((ancho, alto))
    constante = Image.new("L", (ancho, alto), 128)
    if modo == "L":
        img = vertical
    elif modo == "RGBA":
        img = Image.merge("RGBA", (vertical, horizontal, constante, Image.new("L", (ancho, alto), 200)))
    else:
        img = Image.merge("RGB", (vertical, horizontal, constante))
        if modo == "P":
            img = img.convert("P", palette=Image.Palette.ADAPTIVE)
    buffer = io.BytesIO()
    kwargs = {}
    if exif_orientacion:
        exif = Image.Exif()
        exif[274] = exif_orientacion
        kwargs["exif"] = exif
    img.save(buffer, format=formato, **kwargs)
    return buffer.getvalue()


def archivo(nombre="foto.jpg", datos=None, tipo="image/jpeg"):
    """Tupla lista para `files=[('archivos', archivo(...))]`."""
    return ("archivos", (nombre, datos if datos is not None else imagen_bytes(), tipo))


def payload_negocio(tag_ids, **cambios) -> dict:
    base = {
        "nombre_negocio": "Taller Don Pepe",
        "descripcion": "Mecánica automotriz en general: afinaciones, frenos y suspensión.",
        "direccion": "Calle Hidalgo 123, Centro",
        "municipio": "Sombrerete",
        "estado": "Zacatecas",
        "telefono": "433 123 4567",
        "whatsapp": "+52 433 123 4567",
        "tag_ids": list(tag_ids),
        "precios": [],
    }
    base.update(cambios)
    return base
