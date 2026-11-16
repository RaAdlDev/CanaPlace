"""Normalización de texto para búsquedas y comparación de zonas (sin acentos, minúsculas)."""
import unicodedata


def normalizar(texto: str) -> str:
    descompuesto = unicodedata.normalize("NFKD", texto)
    sin_acentos = "".join(c for c in descompuesto if not unicodedata.combining(c))
    return " ".join(sin_acentos.lower().split())


def clave_zona(municipio: str, estado: str) -> str:
    return f"{normalizar(municipio)}|{normalizar(estado)}"


def parsear_zona(zona: str) -> tuple[str, str]:
    """'Sombrerete, Zacatecas' -> ('Sombrerete', 'Zacatecas'). Lanza ValueError si el formato es inválido."""
    partes = zona.rsplit(",", 1)
    if len(partes) != 2 or not partes[0].strip() or not partes[1].strip():
        raise ValueError("La zona debe tener el formato 'Municipio, Estado'")
    return partes[0].strip(), partes[1].strip()
