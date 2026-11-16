import io

import pytest
from PIL import Image

from tests.conftest import MEDIA
from tests.utils import archivo, imagen_bytes


@pytest.fixture
def negocio(fab, u1, tags):
    return fab.negocio(u1, [tags["Comida"]])


def subir(client, negocio, cuenta, *archivos):
    return client.post(f"/api/posts/{negocio['id']}/imagenes", files=list(archivos), headers=cuenta.headers)


def abrir(client, url) -> Image.Image:
    r = client.get(url)
    assert r.status_code == 200
    return Image.open(io.BytesIO(r.content))


# ------------------------------------------------------------------ POST /api/posts/{id}/imagenes
def test_imagen_grande_se_redimensiona_y_comprime_a_webp(client, negocio, u1):
    original = imagen_bytes(3000, 2000)
    r = subir(client, negocio, u1, archivo("foto.jpg", original))
    assert r.status_code == 201, r.text
    imagenes = r.json()["imagenes"]
    assert len(imagenes) == 1

    principal = abrir(client, imagenes[0]["url"])
    assert principal.format == "WEBP"
    assert principal.size == (1200, 800)  # máx. 1200 px de ancho, proporción conservada
    miniatura = abrir(client, imagenes[0]["miniatura_url"])
    assert miniatura.format == "WEBP" and miniatura.size == (400, 267)

    peso = (MEDIA / imagenes[0]["url"].removeprefix("/media/")).stat().st_size
    assert peso < len(original)  # quedó más ligera que el original
    # la tarjeta ya usa la miniatura
    card = client.get("/api/explore/").json()["items"][0]
    assert card["miniatura_url"] == imagenes[0]["miniatura_url"] and card["imagen_url"] == imagenes[0]["url"]


def test_imagen_pequena_no_se_agranda(client, negocio, u1):
    r = subir(client, negocio, u1, archivo("chica.jpg", imagen_bytes(300, 200)))
    assert abrir(client, r.json()["imagenes"][0]["url"]).size == (300, 200)


def test_png_con_transparencia_y_paleta_funcionan(client, negocio, u1):
    r = subir(
        client, negocio, u1,
        archivo("a.png", imagen_bytes(500, 400, "PNG", "RGBA"), "image/png"),
        archivo("b.png", imagen_bytes(500, 400, "PNG", "P"), "image/png"),
        archivo("c.webp", imagen_bytes(500, 400, "WEBP"), "image/webp"),
    )
    assert r.status_code == 201, r.text
    assert len(r.json()["imagenes"]) == 3
    assert [i["orden"] for i in r.json()["imagenes"]] == [0, 1, 2]


def test_se_corrige_la_orientacion_exif_y_se_eliminan_metadatos(client, negocio, u1):
    r = subir(client, negocio, u1, archivo("giro.jpg", imagen_bytes(600, 300, exif_orientacion=6)))
    img = abrir(client, r.json()["imagenes"][0]["url"])
    assert img.size == (300, 600)  # rotada 90°
    assert not img.getexif()  # sin EXIF (p. ej. sin GPS)


def test_el_orden_continua_en_subidas_posteriores(client, negocio, u1):
    subir(client, negocio, u1, archivo())
    r = subir(client, negocio, u1, archivo(), archivo())
    assert [i["orden"] for i in r.json()["imagenes"]] == [0, 1, 2]


def test_archivo_que_no_es_imagen_se_rechaza(client, negocio, u1):
    r = subir(client, negocio, u1, archivo("virus.jpg", b"esto no es una imagen", "image/jpeg"))
    assert r.status_code == 400
    assert subir(client, negocio, u1, archivo("vacio.jpg", b"")).status_code == 400


def test_imagen_truncada_se_rechaza(client, negocio, u1):
    datos = imagen_bytes(800, 600)
    assert subir(client, negocio, u1, archivo("rota.jpg", datos[: len(datos) // 2])).status_code == 400


def test_formato_no_permitido_415(client, negocio, u1):
    gif = imagen_bytes(100, 100, "GIF", "P")
    r = subir(client, negocio, u1, archivo("a.gif", gif, "image/gif"))
    assert r.status_code == 415


def test_la_extension_no_engana_al_validador(client, negocio, u1):
    # un GIF disfrazado de .jpg con content-type image/jpeg se detecta por su contenido real
    gif = imagen_bytes(100, 100, "GIF", "P")
    assert subir(client, negocio, u1, archivo("falso.jpg", gif, "image/jpeg")).status_code == 415


def test_tamano_maximo_413(client, negocio, u1, settings, monkeypatch):
    monkeypatch.setattr(settings, "MAX_UPLOAD_MB", 0.005)  # ~5 KB
    r = subir(client, negocio, u1, archivo("grande.jpg", imagen_bytes(1500, 1500)))
    assert r.status_code == 413


def test_limite_de_imagenes_por_negocio(client, negocio, u1, settings, monkeypatch):
    monkeypatch.setattr(settings, "MAX_IMAGENES_POR_NEGOCIO", 2)
    assert subir(client, negocio, u1, archivo(), archivo(), archivo()).status_code == 400
    assert subir(client, negocio, u1, archivo(), archivo()).status_code == 201
    assert subir(client, negocio, u1, archivo()).status_code == 400
    assert len(client.get(f"/api/posts/{negocio['id']}").json()["imagenes"]) == 2


def test_subida_atomica_si_una_falla_no_se_guarda_ninguna(client, negocio, u1):
    r = subir(client, negocio, u1, archivo(), archivo("mala.jpg", b"basura"))
    assert r.status_code == 400
    assert client.get(f"/api/posts/{negocio['id']}").json()["imagenes"] == []
    assert not (MEDIA / "negocios" / str(negocio["id"])).exists()


def test_subir_sin_archivos_422(client, negocio, u1):
    assert client.post(f"/api/posts/{negocio['id']}/imagenes", headers=u1.headers).status_code == 422


def test_subir_imagenes_permisos(client, negocio, u1, u2, admin):
    assert subir(client, negocio, u2, archivo()).status_code == 403
    assert subir(client, negocio, admin, archivo()).status_code == 403
    assert client.post(f"/api/posts/{negocio['id']}/imagenes", files=[archivo()]).status_code == 401
    assert client.post("/api/posts/9999/imagenes", files=[archivo()], headers=u1.headers).status_code == 404


# ------------------------------------------------------------------ DELETE /api/posts/{id}/imagenes/{imagen_id}
def test_eliminar_imagen_borra_registro_y_archivos(client, negocio, u1):
    imagenes = subir(client, negocio, u1, archivo(), archivo()).json()["imagenes"]
    primera = imagenes[0]
    r = client.delete(f"/api/posts/{negocio['id']}/imagenes/{primera['id']}", headers=u1.headers)
    assert r.status_code == 204
    assert not (MEDIA / primera["url"].removeprefix("/media/")).exists()
    assert not (MEDIA / primera["miniatura_url"].removeprefix("/media/")).exists()
    assert client.get(primera["url"]).status_code == 404
    restantes = client.get(f"/api/posts/{negocio['id']}").json()["imagenes"]
    assert [i["id"] for i in restantes] == [imagenes[1]["id"]]


def test_eliminar_imagen_permisos_y_404(client, fab, negocio, u1, u2, tags):
    imagen = subir(client, negocio, u1, archivo()).json()["imagenes"][0]
    url = f"/api/posts/{negocio['id']}/imagenes/{imagen['id']}"
    assert client.delete(url, headers=u2.headers).status_code == 403
    assert client.delete(url).status_code == 401
    assert client.delete(f"/api/posts/{negocio['id']}/imagenes/9999", headers=u1.headers).status_code == 404
    # una imagen de OTRO negocio no se puede borrar usando mi negocio en la ruta
    otro = fab.negocio(u2, [tags["Tareas"]])
    ajena = subir(client, otro, u2, archivo()).json()["imagenes"][0]
    r = client.delete(f"/api/posts/{negocio['id']}/imagenes/{ajena['id']}", headers=u1.headers)
    assert r.status_code == 404
    assert client.get(ajena["url"]).status_code == 200
