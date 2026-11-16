import { useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BadgeCheck, MessageSquare, Store, Users } from 'lucide-react'
import { ErrorState, Spinner } from '../components/common/States'
import { useAsync } from '../hooks/useAsync'
import { useTitle } from '../hooks/useTitle'
import { superAdmin } from '../services/api'
import { formatoFechaCorta } from '../utils/format'

const COLOR = '#0f766e'

function Kpi({ icono: Icono, etiqueta, valor, testid }) {
  return (
    <div className="kpi" data-testid={testid}>
      <span className="kpi-icono"><Icono size={22} aria-hidden="true" /></span>
      <div>
        <div className="kpi-valor">{valor ?? 0}</div>
        <div className="kpi-etiqueta">{etiqueta}</div>
      </div>
    </div>
  )
}

/** Métricas globales (solo super_admin): KPIs y gráficos interactivos. */
export default function SuperAdminView() {
  useTitle('Métricas')
  const [periodo, setPeriodo] = useState('dia')
  const metricas = useAsync((s) => superAdmin.metricas(s), [])
  const actividad = useAsync((s) => superAdmin.actividad({ periodo }, s), [periodo])
  const tags = useAsync((s) => superAdmin.distribucionTags(s), [])

  const m = metricas.data
  
  // Listas y puntos seguros con respaldos en arreglos vacíos
  const puntosActividad = Array.isArray(actividad.data?.puntos) ? actividad.data.puntos : []
  const tagsDistribucion = Array.isArray(tags.data) ? tags.data : []

  const puntos = puntosActividad.map((p) => ({
    etiqueta: periodo === 'semana' ? `Sem. ${formatoFechaCorta(p.inicio)}` : formatoFechaCorta(p.inicio),
    usuarios: p.usuarios_activos ?? 0,
  }))

  const distribucion = tagsDistribucion.map((t) => ({ 
    nombre: `${t.icono ? `${t.icono} ` : ''}${t.nombre ?? 'Sin nombre'}`, 
    negocios: t.total_negocios ?? 0 
  }))

  return (
    <section aria-labelledby="titulo-metricas">
      <h2 id="titulo-metricas">Métricas de la plataforma</h2>
      {metricas.loading && !m && <Spinner />}
      {metricas.error && <ErrorState error={metricas.error} onRetry={metricas.recargar} />}
      {m && (
        <>
          <div className="kpis">
            <Kpi icono={Users} etiqueta="Usuarios" valor={m.total_usuarios} testid="kpi-usuarios" />
            <Kpi icono={Store} etiqueta="Negocios publicados" valor={m.total_negocios} testid="kpi-negocios" />
            <Kpi icono={BadgeCheck} etiqueta="Negocios verificados" valor={m.negocios_verificados} testid="kpi-verificados" />
            <Kpi icono={MessageSquare} etiqueta="Reseñas totales" valor={m.total_resenas} testid="kpi-resenas" />
          </div>
          <p className="texto-suave activos-resumen" data-testid="activos-resumen">
            Usuarios activos: <strong>{m.usuarios_activos_hoy ?? 0}</strong> hoy · <strong>{m.usuarios_activos_7_dias ?? 0}</strong> en 7 días · <strong>{m.usuarios_activos_30_dias ?? 0}</strong> en 30 días
          </p>
        </>
      )}

      <div className="grafica-tarjeta">
        <div className="fila-titulo">
          <h3>Usuarios activos</h3>
          <div className="segmentado" role="group" aria-label="Periodo de la gráfica">
            <button type="button" aria-pressed={periodo === 'dia'} className={periodo === 'dia' ? 'activo' : ''} onClick={() => setPeriodo('dia')}>Por día</button>
            <button type="button" aria-pressed={periodo === 'semana'} className={periodo === 'semana' ? 'activo' : ''} onClick={() => setPeriodo('semana')}>Por semana</button>
          </div>
        </div>
        {actividad.error && <ErrorState error={actividad.error} onRetry={actividad.recargar} />}
        {!actividad.error && (
          <div className="grafica" role="img" aria-label="Gráfica de usuarios activos" data-testid="grafica-actividad">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={puntos} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="relleno" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={COLOR} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={COLOR} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="etiqueta" tick={{ fontSize: 12 }} interval="preserveStartEnd" minTickGap={24} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [v, 'Usuarios activos']} />
                <Area type="monotone" dataKey="usuarios" stroke={COLOR} strokeWidth={2} fill="url(#relleno)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grafica-tarjeta">
        <h3>Negocios por categoría</h3>
        {tags.error && <ErrorState error={tags.error} onRetry={tags.recargar} />}
        {tags.data && distribucion.length === 0 && <p className="texto-suave">Aún no hay categorías.</p>}
        {distribucion.length > 0 && (
          <div className="grafica" style={{ height: Math.max(220, distribucion.length * 42) }} role="img" aria-label="Distribución de negocios por categoría" data-testid="grafica-tags">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distribucion} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="nombre" width={120} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [v, 'Negocios']} cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="negocios" fill={COLOR} radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  )
}