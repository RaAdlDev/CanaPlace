import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useAsync } from './useAsync'

const diferido = () => {
  let resolver, rechazar
  const promesa = new Promise((ok, no) => ((resolver = ok), (rechazar = no)))
  return { promesa, resolver, rechazar }
}

describe('useAsync', () => {
  it('carga datos y expone loading', async () => {
    const { result } = renderHook(() => useAsync(async () => 'hola', []))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.data).toBe('hola'))
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('una respuesta vieja (más lenta) nunca pisa a la más reciente', async () => {
    const A = diferido()
    const B = diferido()
    const { result, rerender } = renderHook(({ q }) => useAsync(() => (q === 'a' ? A.promesa : B.promesa), [q]), { initialProps: { q: 'a' } })
    rerender({ q: 'b' }) // el usuario cambió el filtro antes de que llegara la respuesta de "a"
    await act(async () => B.resolver('resultado-b'))
    await act(async () => A.resolver('resultado-a')) // llega tarde
    expect(result.current.data).toBe('resultado-b')
  })

  it('cancela la petición anterior con AbortSignal', async () => {
    const señales = []
    const { rerender } = renderHook(({ q }) => useAsync((signal) => (señales.push(signal), new Promise(() => {})), [q]), { initialProps: { q: 1 } })
    rerender({ q: 2 })
    expect(señales[0].aborted).toBe(true)
    expect(señales[1].aborted).toBe(false)
  })

  it('conserva los datos previos mientras recarga (la lista no parpadea)', async () => {
    const B = diferido()
    const { result, rerender } = renderHook(({ q }) => useAsync(() => (q === 'a' ? Promise.resolve('datos-a') : B.promesa), [q]), { initialProps: { q: 'a' } })
    await waitFor(() => expect(result.current.data).toBe('datos-a'))
    rerender({ q: 'b' })
    await waitFor(() => expect(result.current.loading).toBe(true))
    expect(result.current.data).toBe('datos-a')
    await act(async () => B.resolver('datos-b'))
    expect(result.current.data).toBe('datos-b')
  })

  it('expone el error y permite reintentar con recargar()', async () => {
    let intentos = 0
    const { result } = renderHook(() => useAsync(async () => { if (++intentos === 1) throw new Error('falló'); return 'ok' }, []))
    await waitFor(() => expect(result.current.error).toBeTruthy())
    expect(result.current.data).toBeUndefined()
    act(() => result.current.recargar())
    await waitFor(() => expect(result.current.data).toBe('ok'))
    expect(result.current.error).toBeNull()
  })
})
