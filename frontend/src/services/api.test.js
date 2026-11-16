import { AxiosError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, limpiar, onSesionExpirada } from './api'

const original = api.defaults.adapter
afterEach(() => {
  api.defaults.adapter = original
  onSesionExpirada(null)
})

/** Sustituye el adaptador HTTP: registra la petición y responde con `status`. */
function simular(status = 200, data = {}) {
  const peticiones = []
  api.defaults.adapter = async (config) => {
    peticiones.push(config)
    const respuesta = { data, status, statusText: '', headers: {}, config }
    if (status >= 400) throw new AxiosError('fallo', 'ERR_BAD_REQUEST', config, null, respuesta)
    return respuesta
  }
  return peticiones
}

describe('cliente de la API', () => {
  it('serializa los arreglos como la API los espera: tag=1&tag=2', () => {
    expect(api.getUri({ url: '/explore/', params: { tag: [1, 3], q: 'taller', page: 2 } })).toBe('/api/explore/?tag=1&tag=3&q=taller&page=2')
  })

  it('limpiar quita lo vacío pero conserva false y 0', () => {
    expect(limpiar({ q: '', zona: undefined, tag: [], page: 0, solo_zona: false, orden: 'fecha', x: null })).toEqual({ page: 0, solo_zona: false, orden: 'fecha' })
  })

  it('envía el token JWT guardado, salvo en login y registro', async () => {
    localStorage.setItem('canaplace_token', 'abc.def.ghi')
    const peticiones = simular()
    await api.get('/auth/me')
    await api.post('/auth/login', {}, { skipAuth: true })
    expect(peticiones[0].headers.Authorization).toBe('Bearer abc.def.ghi')
    expect(peticiones[1].headers.Authorization).toBeUndefined()
  })

  it('no envía Authorization si no hay sesión', async () => {
    const peticiones = simular()
    await api.get('/home/')
    expect(peticiones[0].headers.Authorization).toBeUndefined()
  })

  it('un 401 con token enviado avisa que la sesión expiró', async () => {
    localStorage.setItem('canaplace_token', 'vencido')
    const aviso = vi.fn()
    onSesionExpirada(aviso)
    simular(401, { detail: 'No autenticado' })
    await expect(api.get('/auth/me')).rejects.toMatchObject({ response: { status: 401 } })
    expect(aviso).toHaveBeenCalledTimes(1)
  })

  it('un 401 en el login (credenciales malas, sin token) NO cierra sesión', async () => {
    const aviso = vi.fn()
    onSesionExpirada(aviso)
    simular(401)
    await expect(api.post('/auth/login', {}, { skipAuth: true })).rejects.toBeTruthy()
    expect(aviso).not.toHaveBeenCalled()
  })

  it('otros errores (403, 404, 422) no cierran la sesión', async () => {
    localStorage.setItem('canaplace_token', 'valido')
    const aviso = vi.fn()
    onSesionExpirada(aviso)
    for (const status of [403, 404, 422]) {
      simular(status)
      await expect(api.get('/algo')).rejects.toBeTruthy()
    }
    expect(aviso).not.toHaveBeenCalled()
  })
})
