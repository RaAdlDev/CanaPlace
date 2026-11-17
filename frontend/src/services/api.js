import axios from 'axios'
import { TOKEN_KEY } from '../utils/constants'

// Si estamos en producción (Railway), apunta directamente al backend; si es local, usa '/api' (proxy de Vite)
const baseURL = import.meta.env.PROD 
  ? 'https://canaplacedev.up.railway.app/api' 
  : '/api'

/**
 * Cliente de la API de CanaPlace (FastAPI).
 */
export const api = axios.create({
  baseURL: baseURL,
  timeout: 30000,
  // FastAPI espera ?tag=1&tag=2 (no tag[]=1&tag[]=2)
  paramsSerializer: { indexes: null },
})
// ... (el resto de tus interceptores y funciones se quedan igual)

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token && !config.skipAuth) config.headers.Authorization = `Bearer ${token}`
  return config
})

let alExpirarSesion = null
export const onSesionExpirada = (fn) => {
  alExpirarSesion = fn
}

api.interceptors.response.use(
  (r) => r,
  (error) => {
    // 401 con token enviado = sesión vencida o usuario eliminado
    if (error.response?.status === 401 && error.config?.headers?.Authorization && alExpirarSesion) {
      alExpirarSesion()
    }
    return Promise.reject(error)
  },
)

/** Quita parámetros vacíos para no ensuciar la URL ni enviar filtros en blanco. */
export function limpiar(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)),
  )
}

const get = (url, params, signal) => api.get(url, { params: limpiar(params), signal }).then((r) => r.data)
const enviar = (metodo, url, data, opciones) => api[metodo](url, data, opciones).then((r) => r.data)
const borrar = (url) => api.delete(url).then(() => null)

// ---------------------------------------------------------------- autenticación
export const auth = {
  registro: (d) => enviar('post', '/auth/registro', d, { skipAuth: true }),
  login: (d) => enviar('post', '/auth/login', d, { skipAuth: true }),
  me: (signal) => get('/auth/me', {}, signal),
}

// ---------------------------------------------------------------- público
export const inicio = (signal) => get('/home/', {}, signal)
export const explorar = (params, signal) => get('/explore/', params, signal)
export const categorias = (params, signal) => get('/categories/', params, signal)
export const zonas = (signal) => get('/zonas/', {}, signal)

// ---------------------------------------------------------------- negocios
export const negocios = {
  detalle: (id, signal) => get(`/posts/${id}`, {}, signal),
  mio: (signal) => get('/posts/me', {}, signal),
  relacionados: (id, limit = 6, signal) => get(`/posts/${id}/relacionados`, { limit }, signal),
  crear: (d) => enviar('post', '/posts/', d),
  actualizar: (id, d) => enviar('patch', `/posts/${id}`, d),
  eliminar: (id) => borrar(`/posts/${id}`),
  subirImagenes: (id, archivos, onProgress) => {
    const form = new FormData()
    archivos.forEach((a) => form.append('archivos', a))
    return enviar('post', `/posts/${id}/imagenes`, form, {
      timeout: 120000,
      onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
    })
  },
  eliminarImagen: (id, imagenId) => borrar(`/posts/${id}/imagenes/${imagenId}`),
qrUrl: (id, descargar = false) => `${api.defaults.baseURL}/posts/${id}/qr${descargar ? '?descargar=true' : ''}`,
}

// ---------------------------------------------------------------- reseñas
export const resenas = {
  listar: (id, params, signal) => get(`/posts/${id}/resenas`, params, signal),
  mia: (id, signal) => get(`/posts/${id}/resenas/mia`, {}, signal),
  crear: (id, d) => enviar('post', `/posts/${id}/resenas`, d),
  editar: (resenaId, d) => enviar('patch', `/resenas/${resenaId}`, d),
  eliminar: (resenaId) => borrar(`/resenas/${resenaId}`),
}

// ---------------------------------------------------------------- administración
export const admin = {
  negocios: (params, signal) => get('/admin/negocios', params, signal),
  editarNegocio: (id, d) => enviar('patch', `/admin/negocios/${id}`, d),
  eliminarNegocio: (id) => borrar(`/admin/negocios/${id}`),
  verificar: (id, verificado) => enviar('patch', `/admin/negocios/${id}/verificacion`, { verificado }),
  usuarios: (params, signal) => get('/admin/usuarios', params, signal),
  eliminarUsuario: (id) => borrar(`/admin/usuarios/${id}`),
  crearTag: (d) => enviar('post', '/admin/tags', d),
  actualizarTag: (id, d) => enviar('put', `/admin/tags/${id}`, d),
  eliminarTag: (id) => borrar(`/admin/tags/${id}`),
}

export const superAdmin = {
  metricas: (signal) => get('/super-admin/metricas', {}, signal),
  actividad: (params, signal) => get('/super-admin/actividad', params, signal),
  distribucionTags: (signal) => get('/super-admin/distribucion-tags', {}, signal),
  cambiarRol: (id, rol) => enviar('patch', `/super-admin/usuarios/${id}/rol`, { rol }),
}
/**
 * Construye la URL absoluta o relativa correcta para recursos multimedia (/media/...).
 */
/**
 * Construye la URL absoluta correcta hacia el backend para recursos multimedia (/media/...).
 */
/**
 * Construye la URL absoluta hacia el backend para recursos multimedia (/media/...).
 */
export function urlMedia(rutaRelativa) {
  if (!rutaRelativa) return ''
  if (rutaRelativa.startsWith('http://') || rutaRelativa.startsWith('https://')) {
    return rutaRelativa
  }
  
  // Limpiamos la ruta para evitar duplicados
  const limpia = rutaRelativa.replace(/^\/+/, '').replace(/^media\/+/, '')
  
  // Forzamos el dominio exacto de tu backend en producción de Railway
  const backendProduccion = 'https://canaplacedev.up.railway.app'
  
  // Si estamos en desarrollo local (Vite dev server), usamos ruta relativa para el proxy.
  // En cualquier otro caso (producción), usamos siempre la URL absoluta del backend.
  const base = import.meta.env.DEV ? '' : backendProduccion
  
  return `${base}/media/${limpia}`
}