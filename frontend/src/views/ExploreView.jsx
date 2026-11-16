import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { BusinessCardSkeleton, BusinessGrid } from '../components/business/BusinessCard'
import { EmptyState, ErrorState } from '../components/common/States'
import Pagination from '../components/common/Pagination'
import SearchFilterBar from '../components/home/SearchFilterBar'
import { useAsync } from '../hooks/useAsync'
import { useDebounce } from '../hooks/useDebounce'
import { useTitle } from '../hooks/useTitle'
import { categorias, explorar, zonas } from '../services/api'
import { ORDEN_OPCIONES, PAGE_SIZE } from '../utils/constants'
import { pluralNegocios } from '../utils/format'

/**
 * Exploración avanzada. Todos los filtros viven en la URL (?q=&tag=&zona=&orden=&solo=&page=),
 * así que se pueden compartir, funcionan con "atrás" y las categorías enlazan con ?tag=ID.
 */
export default function ExploreView() {
  useTitle('Explorar negocios')
  const [params, setParams] = useSearchParams()

  const q = params.get('q') ?? ''
  const zona = params.get('zona') ?? ''
  const tagIds = params.getAll('tag').map(Number).filter(Number.isInteger)
  const ordenUrl = params.get('orden') ?? 'fecha'
  const orden = ORDEN_OPCIONES.some((o) => o.value === ordenUrl) && !(ordenUrl === 'cercania' && !zona) ? ordenUrl : 'fecha'
  const soloZona = params.get('solo') !== '0'
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1)

  function actualizar(cambios, { reemplazar = false } = {}) {
    const siguiente = new URLSearchParams(params)
    for (const [clave, valor] of Object.entries(cambios)) {
      siguiente.delete(clave)
      if (Array.isArray(valor)) valor.forEach((v) => siguiente.append(clave, v))
      else if (valor !== '' && valor != null) siguiente.set(clave, valor)
    }
    if (!('page' in cambios)) siguiente.delete('page') // cambiar un filtro vuelve a la página 1
    setParams(siguiente, { replace: reemplazar })
  }

  // Búsqueda en tiempo real: el texto se aplica a la URL tras una breve pausa al escribir.
  const [texto, setTexto] = useState(q)
  const textoRetrasado = useDebounce(texto, 350)
  const ultimoEnviado = useRef(q)
  useEffect(() => {
    if (textoRetrasado !== ultimoEnviado.current) {
      ultimoEnviado.current = textoRetrasado
      actualizar({ q: textoRetrasado.trim() }, { reemplazar: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textoRetrasado])
  useEffect(() => {
    if (q !== ultimoEnviado.current.trim()) {
      ultimoEnviado.current = q
      setTexto(q) // cambio externo (botón atrás, enlace compartido)
    }
  }, [q])

  const lista = useAsync(
    (signal) =>
      explorar({ q, tag: tagIds, zona, ordenar_por: orden, solo_zona: zona ? soloZona : undefined, page, limit: PAGE_SIZE }, signal),
    [q, zona, tagIds.join(','), orden, soloZona, page],
  )
  const zonasLista = useAsync((s) => zonas(s), [])
  const tagsLista = useAsync((s) => categorias({}, s), [])

  // Listas seguras con respaldo a arreglo vacío
  const zonasOpciones = Array.isArray(zonasLista.data) ? zonasLista.data : []
  const tagsOpciones = Array.isArray(tagsLista.data) ? tagsLista.data : []
  const datos = lista.data
  const itemsNegocios = Array.isArray(datos?.items) ? datos.items : []

  const zonasConActual = zona && !zonasOpciones.some((z) => z.zona === zona) ? [{ zona, total_negocios: 0 }, ...zonasOpciones] : zonasOpciones

  const activos = (zona ? 1 : 0) + tagIds.length + (orden !== 'fecha' ? 1 : 0)
  const limpiar = () => {
    setTexto('')
    ultimoEnviado.current = ''
    setParams(new URLSearchParams())
  }

  // Al cambiar de página, vuelve al inicio de los resultados.
  const resultados = useRef(null)
  const paginaPrevia = useRef(page)
  useEffect(() => {
    if (paginaPrevia.current !== page) resultados.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    paginaPrevia.current = page
  }, [page])

  return (
    <div className="contenedor seccion explorar">
      <h1 className="titulo-pagina">Explorar negocios</h1>
      <SearchFilterBar
        texto={texto}
        onTexto={setTexto}
        zona={zona}
        onZona={(v) => actualizar(v ? { zona: v } : { zona: '', solo: '', ...(orden === 'cercania' ? { orden: '' } : {}) })}
        zonas={zonasConActual}
        tagIds={tagIds}
        onTag={(id) => actualizar({ tag: tagIds.includes(id) ? tagIds.filter((t) => t !== id) : [...tagIds, id] })}
        tags={tagsOpciones}
        orden={orden}
        onOrden={(v) => actualizar({ orden: v === 'fecha' ? '' : v })}
        soloZona={soloZona}
        onSoloZona={(v) => actualizar({ solo: v ? '' : '0' })}
        activos={activos}
        onLimpiar={limpiar}
      />

      <div ref={resultados} className="resultados" aria-live="polite" aria-busy={lista.loading}>
        {datos && (
          <p className="resultados-total" data-testid="total-resultados">
            {pluralNegocios(datos.total ?? itemsNegocios.length)} {(datos.total ?? itemsNegocios.length) === 1 ? 'encontrado' : 'encontrados'}
            {zona && !soloZona && orden === 'cercania' ? ' · primero los de tu zona' : ''}
          </p>
        )}
        {lista.error && <ErrorState error={lista.error} onRetry={lista.recargar} />}
        {!datos && lista.loading && (
          <div className="rejilla-tarjetas">{Array.from({ length: 6 }, (_, i) => <BusinessCardSkeleton key={i} />)}</div>
        )}
        {datos && itemsNegocios.length === 0 && (
          <EmptyState titulo="No encontramos negocios con esos filtros" icono={SearchX}>
            Prueba con otras palabras o <button type="button" className="enlace-boton" onClick={limpiar}>limpia los filtros</button>.
            {' '}¿Tienes un negocio? <Link to="/registro" state={{ from: '/mi-negocio' }}>Publícalo gratis</Link>.
          </EmptyState>
        )}
        {datos && itemsNegocios.length > 0 && (
          <div className={lista.loading ? 'cargando' : ''}>
            <BusinessGrid negocios={itemsNegocios} />
            <Pagination page={datos.page ?? 1} pages={datos.pages ?? 1} onChange={(p) => actualizar({ page: p === 1 ? '' : p })} />
          </div>
        )}
      </div>
    </div>
  )
}
