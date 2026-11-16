"""Casos de borde y fallos: atomicidad, seguridad de archivos y entradas límite."""
import pytest

from app.security import verify_password
from app.services import imagenes
from tests.conftest import MEDIA
from tests.utils import archivo, imagen_bytes, payload_negocio


def test_si_falla_la_generacion_del_qr_no_queda_un_negocio_a_medias(client, u1, tags, monkeypatch):
    def falla(_):
        raise RuntimeError("disco lleno")

    monkeypatch.setattr("app.services.negocios.generar_qr", falla)
    with pytest.raises(RuntimeError):
        client.post("/api/posts/", json=payload_negocio([tags["Comida"]]), headers=u1.headers)
    monkeypatch.undo()
    assert client.get("/api/posts/me", headers=u1.headers).status_code == 404  # nada se guardó
    assert client.get("/api/explore/").json()["total"] == 0
    # y el usuario puede reintentar sin quedar bloqueado por el "un negocio por usuario"
    assert client.post("/api/posts/", json=payload_negocio([tags["Comida"]]), headers=u1.headers).status_code == 201


def test_eliminar_archivo_nunca_sale_de_media_dir(tmp_path):
    fuera = MEDIA.parent / "no-tocar.txt"
    fuera.write_text("importante")
    imagenes.eliminar_archivo("../no-tocar.txt")
    imagenes.eliminar_archivo("../../../../etc/hostname")
    imagenes.eliminar_archivo(None)
    imagenes.eliminar_archivo("")
    assert fuera.read_text() == "importante"
    # dentro de MEDIA_DIR sí borra
    dentro = MEDIA / "prueba.webp"
    MEDIA.mkdir(parents=True, exist_ok=True)
    dentro.write_bytes(b"x")
    imagenes.eliminar_archivo("prueba.webp")
    assert not dentro.exists()


def test_imagen_con_demasiados_pixeles_se_rechaza(client, fab, u1, tags, monkeypatch):
    negocio = fab.negocio(u1, [tags["Comida"]])
    monkeypatch.setattr(imagenes, "MAX_PIXELES", 1000)  # una imagen de 100x100 = 10 000 px
    r = client.post(f"/api/posts/{negocio['id']}/imagenes", files=[archivo("a.jpg", imagen_bytes(100, 100))], headers=u1.headers)
    assert r.status_code == 400


def test_verify_password_con_hash_corrupto_devuelve_false():
    assert verify_password("lo-que-sea", "esto-no-es-un-hash-bcrypt") is False


def test_telefono_vacio_equivale_a_no_enviado(client, u1, tags):
    r = client.post("/api/posts/", json=payload_negocio([tags["Comida"]], telefono="   ", whatsapp="4331234567"), headers=u1.headers)
    assert r.status_code == 201 and r.json()["telefono"] is None


def test_relacionados_de_un_negocio_sin_etiquetas_es_vacio(client, fab, u1, tags, admin):
    n = fab.negocio(u1, [tags["Comida"]])
    client.delete(f"/api/admin/tags/{tags['Comida']}", headers=admin.headers)  # el negocio queda sin etiquetas
    assert client.get(f"/api/posts/{n['id']}").json()["tags"] == []
    assert client.get(f"/api/posts/{n['id']}/relacionados").json() == []


def test_ids_de_ruta_no_numericos_dan_422(client):
    assert client.get("/api/posts/abc").status_code == 422
    assert client.get("/api/categories/abc/posts").status_code == 422


def test_inyeccion_sql_en_la_busqueda_se_trata_como_texto(client, catalogo):
    for q in ("'; DROP TABLE usuarios; --", "\" OR 1=1 --", "x' UNION SELECT * FROM usuarios --"):
        r = client.get("/api/explore/", params={"q": q})
        assert r.status_code == 200 and r.json()["total"] == 0
    assert client.get("/api/explore/").json()["total"] == 5  # las tablas siguen intactas
