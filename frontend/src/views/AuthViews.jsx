import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/common/Button'
import Field from '../components/common/Field'
import { Spinner } from '../components/common/States'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useTitle } from '../hooks/useTitle'
import { parseApiError } from '../utils/errors'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function destinoTras(location) {
  const from = location.state?.from
  return typeof from === 'string' ? from : '/'
}

/** Formulario compartido por inicio de sesión y registro. */
function FormularioAuth({ modo }) {
  const registro = modo === 'registro'
  useTitle(registro ? 'Crear cuenta' : 'Iniciar sesión')
  const { user, cargando, login, registro: crearCuenta } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [v, setV] = useState({ nombre: '', email: '', password: '' })
  const [errores, setErrores] = useState({})
  const [banner, setBanner] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (cargando) return <div className="contenedor seccion"><Spinner /></div>
  if (user && !enviando) return <Navigate to={destinoTras(location)} replace />

  const cambiar = (campo) => (e) => {
    setV((s) => ({ ...s, [campo]: e.target.value }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  async function enviar(e) {
    e.preventDefault()
    const nuevos = {}
    if (registro && v.nombre.trim().length < 2) nuevos.nombre = 'Escribe tu nombre (mínimo 2 caracteres)'
    if (!EMAIL.test(v.email.trim())) nuevos.email = 'Escribe un correo electrónico válido'
    if (registro && v.password.length < 8) nuevos.password = 'La contraseña debe tener al menos 8 caracteres'
    if (!registro && !v.password) nuevos.password = 'Escribe tu contraseña'
    if (registro && new TextEncoder().encode(v.password).length > 72) nuevos.password = 'La contraseña es demasiado larga (máximo 72 bytes)'
    setErrores(nuevos)
    if (Object.keys(nuevos).length) return setBanner('')

    setEnviando(true)
    setBanner('')
    try {
      const usuario = registro ? await crearCuenta(v.nombre.trim(), v.email.trim(), v.password) : await login(v.email.trim(), v.password)
      toast.success(registro ? `¡Bienvenido a CanaPlace, ${usuario.nombre}!` : `Hola de nuevo, ${usuario.nombre}`)
      navigate(destinoTras(location), { replace: true })
    } catch (err) {
      const { message, fields } = parseApiError(err)
      setErrores(fields)
      setBanner(Object.keys(fields).length ? 'Revisa los campos marcados en rojo.' : message)
      setEnviando(false)
    }
  }

  return (
    <div className="contenedor seccion">
      <div className="auth-tarjeta">
        <h1>{registro ? 'Crea tu cuenta gratis' : 'Inicia sesión'}</h1>
        <p className="texto-suave">{registro ? 'Publica tu negocio y deja que tu comunidad te encuentre.' : 'Accede para administrar tu negocio o dejar reseñas.'}</p>
        <form onSubmit={enviar} noValidate className="formulario">
          {banner && <div className="banner-error" role="alert">{banner}</div>}
          {registro && (
            <Field label="Nombre" error={errores.nombre}>
              {(p) => <input {...p} type="text" value={v.nombre} onChange={cambiar('nombre')} autoComplete="name" />}
            </Field>
          )}
          <Field label="Correo electrónico" error={errores.email}>
            {(p) => <input {...p} type="email" value={v.email} onChange={cambiar('email')} autoComplete="email" inputMode="email" />}
          </Field>
          <Field label="Contraseña" error={errores.password} hint={registro ? 'Mínimo 8 caracteres' : undefined}>
            {(p) => <input {...p} type="password" value={v.password} onChange={cambiar('password')} autoComplete={registro ? 'new-password' : 'current-password'} />}
          </Field>
          <Button type="submit" loading={enviando} className="btn-bloque">{registro ? 'Crear cuenta' : 'Entrar'}</Button>
        </form>
        <p className="auth-cambio">
          {registro ? (
            <>¿Ya tienes cuenta? <Link to="/login" state={location.state}>Inicia sesión</Link></>
          ) : (
            <>¿Aún no tienes cuenta? <Link to="/registro" state={location.state}>Regístrate gratis</Link></>
          )}
        </p>
      </div>
    </div>
  )
}

export const LoginView = () => <FormularioAuth modo="login" />
export const RegistroView = () => <FormularioAuth modo="registro" />
