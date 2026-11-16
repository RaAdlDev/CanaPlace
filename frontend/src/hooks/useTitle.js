import { useEffect } from 'react'

export function useTitle(titulo) {
  useEffect(() => {
    document.title = titulo ? `${titulo} · CanaPlace` : 'CanaPlace · Directorio de emprendedores locales'
  }, [titulo])
}
