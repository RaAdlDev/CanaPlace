import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'

/**
 * Ejecuta `fn(signal)` cuando cambian las dependencias.
 * - Cancela la petición anterior (si el usuario cambia un filtro rápido, la respuesta vieja nunca pisa a la nueva).
 * - Conserva los datos previos mientras carga (la lista no "parpadea" al filtrar).
 */
export function useAsync(fn, deps = []) {
  const [estado, setEstado] = useState({ data: undefined, error: null, loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setEstado((s) => ({ ...s, loading: true, error: null }))
    fn(controller.signal)
      .then((data) => !controller.signal.aborted && setEstado({ data, error: null, loading: false }))
      .catch((error) => {
        if (controller.signal.aborted || axios.isCancel(error)) return
        setEstado({ data: undefined, error, loading: false })
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const recargar = useCallback(() => setVersion((v) => v + 1), [])
  return { ...estado, recargar }
}
