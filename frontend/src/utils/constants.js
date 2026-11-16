// Límites que replica el backend (el servidor siempre vuelve a validarlos).
export const MAX_TAGS = 4
export const MAX_IMAGENES = 8
export const MAX_IMAGEN_MB = 8
export const MAX_PRECIOS = 20
export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp']

export const TOKEN_KEY = 'canaplace_token'
export const PAGE_SIZE = 12

export const ORDEN_OPCIONES = [
  { value: 'fecha', label: 'Más recientes' },
  { value: 'calificacion', label: 'Mejor calificados' },
  { value: 'cercania', label: 'Más cercanos' },
]
