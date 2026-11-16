# CanaPlace

Directorio digital gratuito para pequeños y medianos emprendedores de la zona.

- **Backend** (`backend/`): FastAPI + SQLAlchemy 2 + PostgreSQL, migraciones Alembic.
- **Frontend** (`frontend/`): React 19 + Vite, 100 % en español y responsive (móvil primero), servido por nginx.
- **Docker Compose**: `db` (PostgreSQL) + `api` (FastAPI) + `web` (nginx con el frontend compilado).

## Arranque rápido (Docker)

```bash
cp .env.example .env          # edita POSTGRES_PASSWORD y SECRET_KEY (openssl rand -hex 32)
docker compose up --build
```

- **Sitio:** http://localhost:8080 (puerto `WEB_PORT`). nginx sirve la app y reenvía `/api` y `/media` a la API: el navegador solo habla con este servicio (sin CORS).
- API directa y documentación interactiva: http://localhost:8000/docs
- Al iniciar, el contenedor `api` aplica las migraciones (`alembic upgrade head`) y luego arranca `uvicorn`.
- Volúmenes: `pgdata` (base de datos) y `media` (imágenes comprimidas y códigos QR).
- El **primer usuario que se registre** queda como `super_admin`.
- Pon en `.env` `PUBLIC_BASE_URL` con la URL real del sitio: los códigos QR apuntan a `{PUBLIC_BASE_URL}/negocio/{id}`.

## Desarrollo local (sin Docker)

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                       # apunta DATABASE_URL a tu PostgreSQL
alembic upgrade head
uvicorn app.main:app --reload              # http://localhost:8000

# Frontend (otra terminal)
cd frontend
npm install
npm run dev                                # http://localhost:5173 (el proxy de Vite envía /api y /media a :8000)
```

## Pruebas

| Nivel | Comando | Qué cubre |
|---|---|---|
| Backend | `cd backend && pytest` | 242 pruebas de API (SQLite en memoria). `--exigir-cobertura-endpoints` falla si algún endpoint no recibió una petición exitosa. |
| Backend en PostgreSQL | `python scripts/pytest_con_postgres.py` | La misma suite contra un PostgreSQL real y temporal (no requiere Docker). |
| Frontend (unitarias) | `cd frontend && npm test` | 56 pruebas: utilidades, cliente de API, formulario y sus validaciones, rutas protegidas/sesión, hooks y componentes. Cualquier `console.error` (advertencias de React) las hace fallar. |
| Frontend (E2E) | ver abajo | 60 pruebas en un navegador real contra el sitio completo: flujos, permisos, responsive (360/768/1280 px), nginx y accesibilidad (axe-core, WCAG A/AA). |

### E2E (Playwright)

Las pruebas E2E registran al primer usuario (que será `super_admin`) y crean datos, así que **necesitan una base de datos vacía**. Usa un proyecto de Compose aparte y desechable:

```bash
cp .env.example .env     # con PUBLIC_BASE_URL=http://localhost:8080
docker compose -p canaplace-e2e up --build -d
cd frontend
npm ci && npx playwright install chromium
E2E_BASE_URL=http://localhost:8080 npm run e2e
docker compose -p canaplace-e2e down -v      # borra la base de datos de prueba
```

Dejan capturas de cada vista en tres tamaños en `frontend/e2e/screenshots/` (en `docs/capturas/` hay una selección).

## Endpoints (37)

| Área | Método y ruta | Acceso |
|---|---|---|
| Auth | `POST /api/auth/registro` · `POST /api/auth/login` · `GET /api/auth/me` | público / público / usuario |
| Inicio | `GET /api/home/` (destacados, mejor calificados, últimos verificados) | público |
| Exploración | `GET /api/explore/` (`q`, `tag`×N, `zona`, `ordenar_por`, `solo_zona`, `page`, `limit`) | público |
| Categorías | `GET /api/categories/` · `GET /api/categories/{tag_id}/posts` | público |
| Zonas | `GET /api/zonas/` (alimenta el selector municipio/estado) | público |
| Negocios | `GET /api/posts/` · `GET /api/posts/{id}` · `GET /api/posts/{id}/relacionados` · `GET /api/posts/{id}/qr` | público |
| | `POST /api/posts/` · `GET /api/posts/me` · `PATCH` / `DELETE /api/posts/{id}` | usuario (solo el propietario edita/elimina) |
| Imágenes | `POST /api/posts/{id}/imagenes` (multipart, campo `archivos`) · `DELETE /api/posts/{id}/imagenes/{imagen_id}` | propietario |
| Reseñas | `GET` / `POST /api/posts/{id}/resenas` · `GET /api/posts/{id}/resenas/mia` · `PATCH` / `DELETE /api/resenas/{id}` | público / usuario / autor (el admin puede eliminar) |
| Admin | `GET /api/admin/negocios` · `PATCH` / `DELETE /api/admin/negocios/{id}` · `PATCH /api/admin/negocios/{id}/verificacion` | admin, super_admin |
| | `GET /api/admin/usuarios` · `DELETE /api/admin/usuarios/{id}` | admin, super_admin |
| | `POST /api/admin/tags` · `PUT` / `DELETE /api/admin/tags/{id}` | admin, super_admin |
| Super admin | `GET /api/super-admin/metricas` · `/actividad` · `/distribucion-tags` · `PATCH /api/super-admin/usuarios/{id}/rol` | super_admin |
| Sistema | `GET /api/health` · `GET /media/...` (archivos estáticos) | público |

Los listados devuelven `{items, total, page, limit, pages}`. Autenticación: `Authorization: Bearer <token>`.

## Frontend

Rutas: `/` Inicio · `/explorar` · `/categorias` · `/negocio/:id` (la URL que codifica el QR) · `/mi-negocio` · `/admin/{negocios,usuarios,etiquetas,metricas}` · `/login` · `/registro`.

- **Inicio:** hero con la propuesta de valor, buscador rápido y "Publica tu negocio gratis"; carruseles de destacados (verificados), mejor calificados y últimos verificados; banner de confianza.
- **Explorar:** búsqueda en tiempo real, zona (municipio + estado), categorías múltiples, orden (más recientes / mejor calificados / más cercanos) y paginación. **Todos los filtros viven en la URL**: se pueden compartir, funcionan con "atrás" y las categorías enlazan con `?tag=ID`. La barra de filtros es fija en pantallas grandes y plegable en móvil.
- **Detalle:** galería, contacto (llamar / WhatsApp), mapa, precios, reseñas (calificar, editar, eliminar), modal con **QR imprimible** (diseño de impresión propio) y negocios similares.
- **Mi negocio:** crear o editar el único negocio, fotos (el servidor las comprime), QR y eliminación. Editar/eliminar solo se muestra al propietario.
- **Administración:** barra lateral (pestañas en móvil), tablas que se vuelven tarjetas en móvil, insignias, usuarios y roles, categorías y, para el super admin, métricas con gráficas interactivas.
- Errores del servidor traducidos al español y mostrados junto al campo correcto; sesión con JWT (se renueva al abrir la app y se cierra sola si vence).

## Reglas de negocio implementadas

- **Zona = municipio + estado.** `zona` se envía como `"Municipio, Estado"`; se compara sin importar mayúsculas, acentos ni espacios. Sin coordenadas ni radio.
- **Un negocio por usuario** (restricción única en base de datos).
- **Máximo 4 etiquetas** por negocio (mínimo 1). Solo admins crean/editan/eliminan etiquetas.
- **Destacado = verificado.** La insignia solo la otorgan admins; el dueño no puede autoverificarse.
- **Precio en la tarjeta:** el marcado `es_principal`; si no hay, el más bajo; si no hay precios, `null`. No existe filtro por precio.
- **Búsqueda sin acentos** (`mecanica` encuentra `Mecánica`) sobre nombre, descripción, zona, etiquetas y descripción de precios (platillos/servicios).
- **Imágenes:** se validan por contenido (no por extensión), se corrige la orientación, se redimensionan a máx. 1200 px, se comprimen a WebP, se genera una miniatura de 400 px y se eliminan los metadatos EXIF (p. ej. GPS). Máx. 8 imágenes por negocio y 8 MB por archivo (configurable).
- **QR:** PNG que apunta a `{PUBLIC_BASE_URL}/negocio/{id}`; se genera al crear y se regenera al actualizar o si el archivo falta.
- **Roles:** el primer usuario es `super_admin` (único, garantizado por un índice parcial en la BD). Un admin solo elimina usuarios normales; solo el super_admin elimina admins; nadie elimina al super_admin ni a sí mismo desde el panel.
- **Reseñas:** 1–5 estrellas, una por usuario y negocio; no se puede calificar el negocio propio. El promedio se recalcula al crear, editar o eliminar reseñas, y también al eliminar a un usuario.
- **Actividad:** se registra a lo más una vez por usuario por día (UTC) para las gráficas del super admin.

## Decisiones que tomé y conviene revisar

1. **Precio de la tarjeta:** quedó "principal, y si no hay, el más bajo" (quedó pendiente tu respuesta).
2. **`PATCH /api/super-admin/usuarios/{id}/rol`:** no estaba en el documento, pero sin él no habría forma de crear admins.
3. **Cercanía:** `ordenar_por=cercania` exige `zona`. Con `solo_zona=true` (por defecto) filtra esa zona; con `solo_zona=false` muestra primero la zona y luego el resto.
4. **Varias etiquetas en `tag`:** coinciden con *cualquiera* de ellas (no con todas).
5. **La insignia se conserva** cuando el dueño edita su negocio; un admin puede quitarla.
6. **Endpoint nuevo `GET /api/posts/{id}/resenas/mia`:** el frontend lo necesita para saber si el usuario ya calificó (y mostrarle "editar" en vez del formulario).
7. **Frontend:** moneda en pesos mexicanos (MXN); los números de 10 dígitos se toman como de México (+52) para WhatsApp; paginación numerada en lugar de scroll infinito; el token JWT se guarda en `localStorage` (práctico, pero expuesto si hubiera XSS: por eso el sitio no inserta HTML de usuarios y nginx envía `X-Content-Type-Options`/`X-Frame-Options`).
8. **"Más cercanos":** exige elegir una zona. Con la casilla "Solo mostrar esta zona" activa (por defecto) filtra; desmarcada, muestra primero la zona y luego el resto.

## Pendiente / fuera de alcance

- Sistema de reportes y botón flotante de WhatsApp (ideas opcionales; cada tarjeta y el detalle ya tienen botones de llamada y WhatsApp).
- Límite de intentos de login (rate limiting): recomendado antes de salir a producción, por ejemplo en el proxy inverso.
