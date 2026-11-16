import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { auth, onSesionExpirada } from '../services/api'
import { TOKEN_KEY } from '../utils/constants'
import { useToast } from './ToastContext'

const AuthContext = createContext(null)

/** Gestión de sesión y roles. El token JWT se guarda en localStorage. */
export function AuthProvider({ children }) {
  const toast = useToast()
  const [user, setUser] = useState(null)
  const [cargando, setCargando] = useState(() => !!localStorage.getItem(TOKEN_KEY))

  const cerrarLocal = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
  }, [])

  // Si la API responde 401 con un token enviado, la sesión venció o el usuario fue eliminado.
  useEffect(() => {
    onSesionExpirada(() => {
      if (localStorage.getItem(TOKEN_KEY)) {
        cerrarLocal()
        toast.info('Tu sesión expiró. Inicia sesión de nuevo.')
      }
    })
    return () => onSesionExpirada(null)
  }, [cerrarLocal, toast])

  // Restaura la sesión al abrir la app.
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return
    const controller = new AbortController()
    auth
      .me(controller.signal)
      .then(setUser)
      .catch(() => {})
      .finally(() => !controller.signal.aborted && setCargando(false))
    return () => controller.abort()
  }, [])

  const iniciarSesion = useCallback((respuesta) => {
    localStorage.setItem(TOKEN_KEY, respuesta.access_token)
    setUser(respuesta.usuario)
    return respuesta.usuario
  }, [])

  const login = useCallback(async (email, password) => iniciarSesion(await auth.login({ email, password })), [iniciarSesion])
  const registro = useCallback(
    async (nombre, email, password) => iniciarSesion(await auth.registro({ nombre, email, password })),
    [iniciarSesion],
  )
  const logout = useCallback(() => cerrarLocal(), [cerrarLocal])
  /** Vuelve a leer al usuario (p. ej. después de crear o eliminar su negocio). */
  const refrescarUsuario = useCallback(async () => {
    const actualizado = await auth.me()
    setUser(actualizado)
    return actualizado
  }, [])

  const value = useMemo(
    () => ({
      user,
      cargando,
      esAdmin: user?.rol === 'admin' || user?.rol === 'super_admin',
      esSuperAdmin: user?.rol === 'super_admin',
      login,
      registro,
      logout,
      refrescarUsuario,
    }),
    [user, cargando, login, registro, logout, refrescarUsuario],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
