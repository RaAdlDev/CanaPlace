"""Parámetros de consulta compartidos por los endpoints de búsqueda."""
from typing import Literal

from fastapi import HTTPException, Query, status

from app.services.busqueda import Filtros
from app.services.texto import clave_zona, parsear_zona


def parametros_busqueda(
    q: str | None = Query(None, max_length=100, description="Texto: negocio, platillo, servicio o palabra clave"),
    tag: list[int] = Query(default=[], max_length=10, description="IDs de etiquetas (repetible). Coincide con cualquiera."),
    zona: str | None = Query(None, max_length=210, description="Formato 'Municipio, Estado'"),
    ordenar_por: Literal["calificacion", "fecha", "cercania"] = Query("fecha"),
    solo_zona: bool = Query(
        True,
        description="Con zona: True filtra solo esa zona; False con ordenar_por=cercania muestra primero la zona y luego el resto",
    ),
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=50),
) -> Filtros:
    zona_k = None
    if zona is not None:
        try:
            municipio, estado = parsear_zona(zona)
        except ValueError as exc:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc))
        zona_k = clave_zona(municipio, estado)
    if ordenar_por == "cercania" and zona_k is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "ordenar_por=cercania requiere el parámetro 'zona'"
        )
    return Filtros(
        q=q, tag_ids=tag, zona_clave=zona_k, solo_zona=solo_zona, ordenar_por=ordenar_por, page=page, limit=limit
    )
