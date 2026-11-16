import { useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { ORDEN_OPCIONES } from '../../utils/constants'
import TagChip from '../common/TagChip'

/**
 * Barra de búsqueda y filtros avanzados. Es "sticky" en pantallas grandes y en móvil
 * los filtros se pliegan detrás del botón "Filtros".
 */
export default function SearchFilterBar({ 
  texto = '', 
  onTexto, 
  zona = '', 
  onZona, 
  zonas = [], 
  tagIds = [], 
  onTag, 
  tags = [], 
  orden = '', 
  onOrden, 
  soloZona = false, 
  onSoloZona, 
  activos = 0, 
  onLimpiar 
}) {
  const [abierto, setAbierto] = useState(false)

  // Blindaje total contra cualquier valor nulo o indefinido de la API o del padre
  const zonasSeguras = Array.isArray(zonas) ? zonas : []
  const tagsSeguros = Array.isArray(tags) ? tags : []
  const tagIdsSeguros = Array.isArray(tagIds) ? tagIds : []

  return (
    <div className="filtros" role="search">
      <div className="filtros-fila">
        <div className="buscador">
          <Search size={18} aria-hidden="true" />
          <label htmlFor="filtro-q" className="solo-lector">Buscar negocios</label>
          <input 
            id="filtro-q" 
            type="search" 
            value={texto} 
            onChange={(e) => onTexto(e.target.value)} 
            placeholder="Negocio, platillo, servicio o palabra clave" 
            autoComplete="off" 
          />
          {texto && (
            <button type="button" className="icon-btn" onClick={() => onTexto('')} aria-label="Borrar búsqueda"><X size={16} /></button>
          )}
        </div>
        <button type="button" className="btn btn-secondary filtros-toggle" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} aria-controls="filtros-panel">
          <SlidersHorizontal size={16} aria-hidden="true" /> Filtros{activos > 0 && <span className="contador">{activos}</span>}
        </button>
      </div>

      <div id="filtros-panel" className={`filtros-panel ${abierto ? 'abierto' : ''}`}>
        <div className="filtros-selects">
          <div className="campo">
            <label htmlFor="filtro-zona">Zona</label>
            <select id="filtro-zona" value={zona} onChange={(e) => onZona(e.target.value)}>
              <option value="">Todas las zonas</option>
              {zonasSeguras.map((z) => (
                <option key={z.zona} value={z.zona}>{z.zona} ({z.total_negocios})</option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="filtro-orden">Ordenar por</label>
            <select id="filtro-orden" value={orden} onChange={(e) => onOrden(e.target.value)}>
              {ORDEN_OPCIONES.map((o) => (
                <option key={o.value} value={o.value} disabled={o.value === 'cercania' && !zona}>
                  {o.label}{o.value === 'cercania' && !zona ? ' (elige una zona)' : ''}
                </option>
              ))}
            </select>
          </div>
          {zona && (
            <label className="check filtro-solo">
              <input type="checkbox" checked={soloZona} onChange={(e) => onSoloZona(e.target.checked)} />
              Solo mostrar esta zona
            </label>
          )}
        </div>

        {tagsSeguros.length > 0 && (
          <div className="filtros-tags" role="group" aria-label="Categorías">
            {tagsSeguros.map((t) => (
              <TagChip 
                key={t.id} 
                tag={t} 
                seleccionada={tagIdsSeguros.includes(t.id)} 
                onClick={() => onTag(t.id)} 
              />
            ))}
          </div>
        )}
        {activos > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onLimpiar}><X size={14} aria-hidden="true" /> Limpiar filtros</button>
        )}
      </div>
    </div>
  )
}