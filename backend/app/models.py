"""Modelos de base de datos (SQLAlchemy 2.0)."""
import enum
from datetime import date, datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Rol(str, enum.Enum):
    usuario = "usuario"
    admin = "admin"
    super_admin = "super_admin"


business_tags = Table(
    "business_tags",
    Base.metadata,
    Column("business_id", ForeignKey("business_posts.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class User(Base):
    __tablename__ = "usuarios"
    __table_args__ = (
        # Garantiza a nivel de BD que solo exista UN super_admin (el primer registrado).
        Index(
            "uq_un_solo_super_admin",
            "rol",
            unique=True,
            postgresql_where=text("rol = 'super_admin'"),
            sqlite_where=text("rol = 'super_admin'"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    rol: Mapped[Rol] = mapped_column(
        Enum(Rol, native_enum=False, length=20), default=Rol.usuario, index=True
    )
    fecha_creacion: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    ultima_actividad: Mapped[date | None] = mapped_column(Date, nullable=True)

    negocio: Mapped["BusinessPost | None"] = relationship(
        back_populates="propietario", uselist=False, cascade="all, delete-orphan"
    )
    resenas: Mapped[list["Review"]] = relationship(
        back_populates="usuario", cascade="all, delete-orphan"
    )
    actividad: Mapped[list["ActividadDiaria"]] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )


class ActividadDiaria(Base):
    """Un registro por usuario por día en que estuvo activo (alimenta las gráficas)."""

    __tablename__ = "actividad_diaria"
    __table_args__ = (UniqueConstraint("user_id", "fecha", name="uq_actividad_user_fecha"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    fecha: Mapped[date] = mapped_column(Date, index=True)


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(40), unique=True)
    icono: Mapped[str | None] = mapped_column(String(50), nullable=True)

    negocios: Mapped[list["BusinessPost"]] = relationship(
        secondary=business_tags, back_populates="tags"
    )


class BusinessPost(Base):
    __tablename__ = "business_posts"

    id: Mapped[int] = mapped_column(primary_key=True)
    # unique=True => un negocio por usuario (la versión premium podría ampliarlo)
    propietario_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), unique=True
    )
    nombre_negocio: Mapped[str] = mapped_column(String(120))
    descripcion: Mapped[str] = mapped_column(Text)
    direccion: Mapped[str] = mapped_column(String(255))
    municipio: Mapped[str] = mapped_column(String(100))
    estado: Mapped[str] = mapped_column(String(100))
    # "municipio|estado" normalizado (sin acentos, minúsculas) para comparar zonas
    zona_clave: Mapped[str] = mapped_column(String(210), index=True)
    telefono: Mapped[str | None] = mapped_column(String(20), nullable=True)
    whatsapp: Mapped[str | None] = mapped_column(String(20), nullable=True)
    verificado: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    qr_code_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    promedio_estrellas: Mapped[float] = mapped_column(Float, default=0.0)
    total_resenas: Mapped[int] = mapped_column(Integer, default=0)
    # Texto normalizado (nombre, descripción, zona, tags, precios) para búsqueda sin acentos
    texto_busqueda: Mapped[str] = mapped_column(Text, default="")
    fecha_creacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )
    fecha_actualizacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )

    propietario: Mapped[User] = relationship(back_populates="negocio")
    imagenes: Mapped[list["ImagenNegocio"]] = relationship(
        back_populates="negocio",
        cascade="all, delete-orphan",
        order_by="ImagenNegocio.orden, ImagenNegocio.id",
    )
    precios: Mapped[list["Precio"]] = relationship(
        back_populates="negocio", cascade="all, delete-orphan", order_by="Precio.id"
    )
    tags: Mapped[list[Tag]] = relationship(
        secondary=business_tags, back_populates="negocios", order_by="Tag.nombre"
    )
    resenas: Mapped[list["Review"]] = relationship(
        back_populates="negocio", cascade="all, delete-orphan"
    )


class ImagenNegocio(Base):
    __tablename__ = "imagenes_negocio"

    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(
        ForeignKey("business_posts.id", ondelete="CASCADE"), index=True
    )
    ruta: Mapped[str] = mapped_column(String(255))  # relativa a MEDIA_DIR
    ruta_miniatura: Mapped[str] = mapped_column(String(255))
    orden: Mapped[int] = mapped_column(Integer, default=0)

    negocio: Mapped[BusinessPost] = relationship(back_populates="imagenes")


class Precio(Base):
    __tablename__ = "precios"
    __table_args__ = (CheckConstraint("monto >= 0", name="ck_precio_monto_positivo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(
        ForeignKey("business_posts.id", ondelete="CASCADE"), index=True
    )
    descripcion: Mapped[str] = mapped_column(String(120))
    monto = mapped_column(Numeric(10, 2))
    es_principal: Mapped[bool] = mapped_column(Boolean, default=False)

    negocio: Mapped[BusinessPost] = relationship(back_populates="precios")


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("business_id", "user_id", name="uq_review_business_user"),
        CheckConstraint("estrellas BETWEEN 1 AND 5", name="ck_review_estrellas"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(
        ForeignKey("business_posts.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    estrellas: Mapped[int] = mapped_column(Integer)
    comentario: Mapped[str | None] = mapped_column(Text, nullable=True)
    fecha_creacion: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    negocio: Mapped[BusinessPost] = relationship(back_populates="resenas")
    usuario: Mapped[User] = relationship(back_populates="resenas")
