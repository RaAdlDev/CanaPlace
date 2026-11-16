import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProtectedRoute from '../components/layout/ProtectedRoute'
import { AuthProvider, useAuth } from './AuthContext'
import { ToastProvider } from './ToastContext'

vi.mock('../services/api', async (importar) => ({
  ...(await importar()),
  auth: { me: vi.fn(), login: vi.fn(), registro: vi.fn() },
}))
import { auth } from '../services/api'

const usuario = (rol = 'usuario', extra = {}) => ({ id: 5, nombre: 'Pepe', email: 'p@example.com', rol, negocio_id: null, ...extra })

function App({ rol, inicial = '/privado' }) {
  return (
    <MemoryRouter initialEntries={[inicial]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<p>PANTALLA DE LOGIN</p>} />
            <Route path="/privado" element={<ProtectedRoute rol={rol}><p>CONTENIDO PRIVADO</p></ProtectedRoute>} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  )
}

beforeEach(() => vi.clearAllMocks())

describe('ProtectedRoute', () => {
  it('sin sesión redirige al login', async () => {
    render(<App />)
    expect(await screen.findByText('PANTALLA DE LOGIN')).toBeInTheDocument()
    expect(auth.me).not.toHaveBeenCalled()
  })

  it('con sesión válida muestra el contenido (y restaura al usuario con /auth/me)', async () => {
    localStorage.setItem('canaplace_token', 'tok')
    auth.me.mockResolvedValue(usuario())
    render(<App />)
    expect(await screen.findByText('CONTENIDO PRIVADO')).toBeInTheDocument()
  })

  it('un token que el servidor rechaza vuelve al login', async () => {
    localStorage.setItem('canaplace_token', 'malo')
    auth.me.mockRejectedValue({ response: { status: 401 } })
    render(<App />)
    expect(await screen.findByText('PANTALLA DE LOGIN')).toBeInTheDocument()
  })

  it.each([
    ['admin', 'usuario', true],
    ['admin', 'admin', false],
    ['admin', 'super_admin', false],
    ['super_admin', 'usuario', true],
    ['super_admin', 'admin', true],
    ['super_admin', 'super_admin', false],
  ])('ruta que exige "%s" con un "%s" -> sin permisos: %s', async (exigido, rolUsuario, bloqueado) => {
    localStorage.setItem('canaplace_token', 'tok')
    auth.me.mockResolvedValue(usuario(rolUsuario))
    render(<App rol={exigido} />)
    if (bloqueado) expect(await screen.findByText('No tienes permisos para ver esta sección')).toBeInTheDocument()
    else expect(await screen.findByText('CONTENIDO PRIVADO')).toBeInTheDocument()
  })
})

describe('AuthProvider', () => {
  function Panel() {
    const { user, login, logout, registro, refrescarUsuario, esAdmin, esSuperAdmin } = useAuth()
    return (
      <div>
        <p data-testid="quien">{user ? `${user.nombre}|${user.rol}|${esAdmin}|${esSuperAdmin}` : 'anónimo'}</p>
        <button onClick={() => login('p@example.com', 'x').catch(() => {})}>login</button>
        <button onClick={() => registro('Pepe', 'p@example.com', 'x')}>registro</button>
        <button onClick={logout}>logout</button>
        <button onClick={refrescarUsuario}>refrescar</button>
      </div>
    )
  }
  const montar = () => render(<MemoryRouter><ToastProvider><AuthProvider><Panel /></AuthProvider></ToastProvider></MemoryRouter>)

  it('login guarda el token y el usuario; logout los borra', async () => {
    auth.login.mockResolvedValue({ access_token: 'T1', usuario: usuario('admin') })
    montar()
    expect(screen.getByTestId('quien')).toHaveTextContent('anónimo')
    await userEvent.click(screen.getByText('login'))
    await waitFor(() => expect(screen.getByTestId('quien')).toHaveTextContent('Pepe|admin|true|false'))
    expect(localStorage.getItem('canaplace_token')).toBe('T1')
    await userEvent.click(screen.getByText('logout'))
    expect(screen.getByTestId('quien')).toHaveTextContent('anónimo')
    expect(localStorage.getItem('canaplace_token')).toBeNull()
  })

  it('un login fallido no deja sesión', async () => {
    auth.login.mockRejectedValue({ response: { status: 401 } })
    montar()
    await userEvent.click(screen.getByText('login'))
    expect(screen.getByTestId('quien')).toHaveTextContent('anónimo')
    expect(localStorage.getItem('canaplace_token')).toBeNull()
  })

  it('registro inicia sesión; refrescarUsuario actualiza datos (p. ej. negocio_id)', async () => {
    auth.registro.mockResolvedValue({ access_token: 'T2', usuario: usuario('super_admin') })
    montar()
    await userEvent.click(screen.getByText('registro'))
    await waitFor(() => expect(screen.getByTestId('quien')).toHaveTextContent('Pepe|super_admin|true|true'))
    auth.me.mockResolvedValue(usuario('super_admin', { nombre: 'Pepe R.' }))
    await userEvent.click(screen.getByText('refrescar'))
    await waitFor(() => expect(screen.getByTestId('quien')).toHaveTextContent('Pepe R.'))
  })
})
