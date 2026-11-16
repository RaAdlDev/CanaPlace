"""CanaPlace API - directorio digital gratuito para pequeños emprendedores locales."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.routers import admin, auth, categories, explore, home, posts, reviews, super_admin, zonas
from app.services.imagenes import media_root

settings = get_settings()
media_root().mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    media_root().mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title="CanaPlace API",
    description="Directorio digital gratuito para pequeños y medianos emprendedores de la zona.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (
    auth.router,
    posts.router,
    reviews.router,
    home.router,
    explore.router,
    categories.router,
    zonas.router,
    admin.router,
    super_admin.router,
):
    app.include_router(router)

# Imágenes comprimidas y códigos QR (volumen Docker)
app.mount("/media", StaticFiles(directory=str(media_root())), name="media")


@app.get("/api/health", tags=["Sistema"])
def health():
    return {"status": "ok"}
