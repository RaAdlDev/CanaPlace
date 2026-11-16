import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { puedeEliminar } from './admin/UsuariosAdmin'
import BusinessCard from './business/BusinessCard'
import Modal from './common/Modal'
import { Calificacion, Stars, StarsInput } from './common/Stars'
import TagChip from './common/TagChip'

const negocio = (extra = {}) => ({
  id: 7,
  nombre_negocio: 'Taller Don Pepe',
  imagen_url: '/media/negocios/7/a.webp',
  miniatura_url: '/media/negocios/7/a_thumb.webp',
  verificado: false,
  tags: [{ id: 1, nombre: 'Mecánica', icono: '🔧' }],
  direccion: 'Calle Hidalgo 123',
  municipio: 'Sombrerete',
  estado: 'Zacatecas',
  zona: 'Sombrerete, Zacatecas',
  telefono: '4331234567',
  whatsapp: '4331234567',
  promedio_estrellas: 4.5,
  total_resenas: 2,
  precio: { id: 1, descripcion: 'Afinación', monto: 850, es_principal: true },
  ...extra,
})
const verTarjeta = (n) => render(<MemoryRouter><BusinessCard negocio={n} /></MemoryRouter>)

describe('BusinessCard', () => {
  it('muestra nombre (enlace al detalle), etiquetas, dirección, estrellas y precio', () => {
    verTarjeta(negocio())
    expect(screen.getByRole('link', { name: 'Taller Don Pepe' })).toHaveAttribute('href', '/negocio/7')
    expect(screen.getByText('Mecánica')).toBeInTheDocument()
    expect(screen.getByText('Calle Hidalgo 123, Sombrerete, Zacatecas')).toBeInTheDocument()
    expect(screen.getByText('4.5')).toBeInTheDocument()
    expect(screen.getByText('$850.00')).toBeInTheDocument()
    expect(screen.getByText('Afinación')).toBeInTheDocument()
    expect(document.querySelector('img')).toHaveAttribute('src', '/media/negocios/7/a_thumb.webp')
  })

  it('la insignia verificada solo aparece si el negocio está verificado', () => {
    const { unmount } = verTarjeta(negocio({ verificado: false }))
    expect(screen.queryByTestId('insignia-verificada')).not.toBeInTheDocument()
    unmount()
    verTarjeta(negocio({ verificado: true }))
    expect(screen.getByTestId('insignia-verificada')).toHaveAttribute('title', 'Insignia Local Verificada')
  })

  it('botones de llamada y WhatsApp con los enlaces correctos', () => {
    verTarjeta(negocio())
    expect(screen.getByRole('link', { name: 'Llamar a Taller Don Pepe' })).toHaveAttribute('href', 'tel:4331234567')
    const wa = screen.getByRole('link', { name: /WhatsApp a Taller Don Pepe/ })
    expect(wa.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/524331234567\?text=/)
    expect(wa).toHaveAttribute('target', '_blank')
    expect(wa).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('omite el medio de contacto que no existe', () => {
    verTarjeta(negocio({ whatsapp: null }))
    expect(screen.getByRole('link', { name: /Llamar/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument()
  })

  it('sin precio y sin reseñas muestra textos de respaldo y un marcador en lugar de imagen', () => {
    verTarjeta(negocio({ precio: null, total_resenas: 0, promedio_estrellas: 0, miniatura_url: null, imagen_url: null }))
    expect(screen.getByText('Precio a consultar')).toBeInTheDocument()
    expect(screen.getByText('Sin reseñas aún')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
  })
})

describe('Stars', () => {
  it('describe la calificación para lectores de pantalla y pinta estrellas parciales', () => {
    render(<Stars valor={4.5} />)
    expect(screen.getByRole('img', { name: '4.5 de 5 estrellas' })).toBeInTheDocument()
    const llenas = [...document.querySelectorAll('.estrella-llena')].map((e) => e.style.width)
    expect(llenas).toEqual(['100%', '100%', '100%', '100%', '50%'])
  })

  it('el selector funciona como radiogrupo', async () => {
    const alCambiar = vi.fn()
    function Demo() {
      const [v, setV] = useState(0)
      return <StarsInput valor={v} onChange={(n) => (alCambiar(n), setV(n))} />
    }
    render(<Demo />)
    await userEvent.click(screen.getByRole('radio', { name: '4 estrellas' }))
    expect(alCambiar).toHaveBeenCalledWith(4)
    expect(screen.getByRole('radio', { name: '4 estrellas' })).toBeChecked()
    expect(screen.getByRole('radio', { name: '5 estrellas' })).not.toBeChecked()
  })

  it('Calificacion resume promedio y total', () => {
    const { unmount } = render(<Calificacion promedio={4.8} total={12} />)
    expect(screen.getByText('4.8')).toBeInTheDocument()
    expect(screen.getByText('/ 5 (12)')).toBeInTheDocument()
    unmount()
    render(<Calificacion promedio={0} total={0} />)
    expect(screen.getByText('Sin reseñas aún')).toBeInTheDocument()
  })
})

describe('TagChip', () => {
  it('como chip seleccionable expone aria-pressed y respeta "deshabilitada"', async () => {
    const alClic = vi.fn()
    const { rerender } = render(<TagChip tag={{ id: 1, nombre: 'Comida', icono: '🍽️' }} seleccionada onClick={alClic} />)
    const chip = screen.getByRole('button', { name: 'Comida' })
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(chip)
    expect(alClic).toHaveBeenCalled()
    rerender(<TagChip tag={{ id: 1, nombre: 'Comida' }} onClick={alClic} deshabilitada />)
    expect(screen.getByRole('button', { name: 'Comida' })).toBeDisabled()
  })
})

describe('Modal', () => {
  it('Escape y clic fuera lo cierran, el foco entra al diálogo y regresa al cerrar', async () => {
    const alCerrar = vi.fn()
    function Demo() {
      const [abierto, setAbierto] = useState(false)
      return (
        <>
          <button onClick={() => setAbierto(true)}>Abrir</button>
          {abierto && <Modal titulo="Mi diálogo" onClose={() => (alCerrar(), setAbierto(false))}><input aria-label="Dentro" /></Modal>}
        </>
      )
    }
    render(<Demo />)
    const boton = screen.getByRole('button', { name: 'Abrir' })
    await userEvent.click(boton)
    const dialogo = screen.getByRole('dialog', { name: 'Mi diálogo' })
    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    expect(within(dialogo).getByLabelText('Dentro')).toHaveFocus() // el foco entra al diálogo
    expect(document.body.style.overflow).toBe('hidden') // se bloquea el scroll del fondo
    await userEvent.keyboard('{Escape}')
    expect(alCerrar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(boton).toHaveFocus() // y vuelve a quien lo abrió
    expect(document.body.style.overflow).not.toBe('hidden')
  })
})

describe('reglas de eliminación de usuarios (igual que el backend)', () => {
  const sa = { id: 1, rol: 'super_admin' }
  const adm = { id: 2, rol: 'admin' }
  const usr = { id: 3, rol: 'usuario' }
  it('nadie elimina al super admin ni a sí mismo', () => {
    expect(puedeEliminar(sa, sa)).toBe(false)
    expect(puedeEliminar(adm, sa)).toBe(false)
    expect(puedeEliminar(adm, adm)).toBe(false)
  })
  it('un admin elimina usuarios pero no administradores; el super admin sí a ambos', () => {
    expect(puedeEliminar(adm, usr)).toBe(true)
    expect(puedeEliminar(adm, { id: 9, rol: 'admin' })).toBe(false)
    expect(puedeEliminar(sa, { id: 9, rol: 'admin' })).toBe(true)
    expect(puedeEliminar(sa, usr)).toBe(true)
  })
})
