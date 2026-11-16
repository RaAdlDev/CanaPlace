"""Conversión de modelos ORM a esquemas de respuesta."""
from app.models import BusinessPost, User
from app.schemas import (
    ImagenOut,
    NegocioAdminOut,
    NegocioCard,
    NegocioDetalle,
    PrecioOut,
    TagOut,
    UsuarioOut,
)


def media_url(ruta: str | None) -> str | None:
    return f"/media/{ruta}" if ruta else None


def _precio_out(p) -> PrecioOut:
    return PrecioOut(id=p.id, descripcion=p.descripcion, monto=float(p.monto), es_principal=p.es_principal)


def precio_destacado(negocio: BusinessPost) -> PrecioOut | None:
    """El precio marcado como principal; si no hay, el más bajo."""
    if not negocio.precios:
        return None
    principal = next((p for p in negocio.precios if p.es_principal), None)
    elegido = principal or min(negocio.precios, key=lambda p: (p.monto, p.id))
    return _precio_out(elegido)


def _campos_card(n: BusinessPost) -> dict:
    primera = n.imagenes[0] if n.imagenes else None
    return dict(
        id=n.id,
        nombre_negocio=n.nombre_negocio,
        imagen_url=media_url(primera.ruta) if primera else None,
        miniatura_url=media_url(primera.ruta_miniatura) if primera else None,
        verificado=n.verificado,
        tags=[TagOut.model_validate(t) for t in n.tags],
        direccion=n.direccion,
        municipio=n.municipio,
        estado=n.estado,
        zona=f"{n.municipio}, {n.estado}",
        telefono=n.telefono,
        whatsapp=n.whatsapp,
        promedio_estrellas=n.promedio_estrellas,
        total_resenas=n.total_resenas,
        precio=precio_destacado(n),
    )


def a_card(n: BusinessPost) -> NegocioCard:
    return NegocioCard(**_campos_card(n))


def a_detalle(n: BusinessPost) -> NegocioDetalle:
    return NegocioDetalle(
        **_campos_card(n),
        descripcion=n.descripcion,
        imagenes=[
            ImagenOut(id=i.id, url=media_url(i.ruta), miniatura_url=media_url(i.ruta_miniatura), orden=i.orden)
            for i in n.imagenes
        ],
        precios=[_precio_out(p) for p in n.precios],
        propietario_id=n.propietario_id,
        qr_code_url=media_url(n.qr_code_path),
        fecha_creacion=n.fecha_creacion,
        fecha_actualizacion=n.fecha_actualizacion,
    )


def a_admin(n: BusinessPost) -> NegocioAdminOut:
    return NegocioAdminOut(
        **_campos_card(n),
        propietario_id=n.propietario_id,
        propietario_nombre=n.propietario.nombre,
        propietario_email=n.propietario.email,
        fecha_creacion=n.fecha_creacion,
    )


def a_usuario(user: User) -> UsuarioOut:
    return UsuarioOut(
        id=user.id,
        nombre=user.nombre,
        email=user.email,
        rol=user.rol,
        fecha_creacion=user.fecha_creacion,
        negocio_id=user.negocio.id if user.negocio else None,
    )
