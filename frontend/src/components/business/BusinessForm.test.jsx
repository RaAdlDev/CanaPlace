import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BusinessForm, { validarNegocio } from './BusinessForm'

const TAGS = ['Mecánica', 'Comida', 'Hecho a mano', 'Tareas', 'Servicios'].map((nombre, i) => ({ id: i + 1, nombre, icono: null }))
const valido = () => ({
  nombre_negocio: 'Taller Don Pepe', descripcion: 'Mecánica automotriz en general.', direccion: 'Calle Hidalgo 123',
  municipio: 'Sombrerete', estado: 'Zacatecas', telefono: '433 123 4567', whatsapp: '', tag_ids: [1], precios: [],
})

describe('validarNegocio (mismas reglas que el backend)', () => {
  it('acepta datos válidos', () => expect(validarNegocio(valido())).toEqual({}))

  it('marca cada campo con su mensaje', () => {
    const e = validarNegocio({ ...valido(), nombre_negocio: 'A', descripcion: 'corta', direccion: '', municipio: ' ', estado: '', tag_ids: [] })
    expect(Object.keys(e).sort()).toEqual(['descripcion', 'direccion', 'estado', 'municipio', 'nombre_negocio', 'tag_ids'])
    expect(e.nombre_negocio).toBe('El nombre debe tener al menos 2 caracteres')
  })

  it('exige al menos un medio de contacto y teléfonos válidos', () => {
    expect(validarNegocio({ ...valido(), telefono: '', whatsapp: '' }).contacto).toMatch(/al menos un medio de contacto/)
    expect(validarNegocio({ ...valido(), telefono: 'abc' }).telefono).toMatch(/Teléfono inválido/)
    expect(validarNegocio({ ...valido(), telefono: '', whatsapp: '12' }).whatsapp).toMatch(/WhatsApp inválido/)
    expect(validarNegocio({ ...valido(), telefono: '', whatsapp: '4331234567' })).toEqual({}) // basta con WhatsApp
  })

  it('valida los precios; las filas completamente vacías se ignoran', () => {
    const fila = (descripcion, monto) => ({ clave: 1, descripcion, monto, es_principal: false })
    expect(validarNegocio({ ...valido(), precios: [fila('', '')] })).toEqual({})
    expect(validarNegocio({ ...valido(), precios: [fila('Corte', '')] })['precios.0.monto']).toBe('Escribe un monto válido')
    expect(validarNegocio({ ...valido(), precios: [fila('', '50')] })['precios.0.descripcion']).toBe('Describe el producto o servicio')
    expect(validarNegocio({ ...valido(), precios: [fila('X', '-5')] })['precios.0.monto']).toBe('Escribe un monto válido')
    expect(validarNegocio({ ...valido(), precios: [fila('X', '1.999')] })['precios.0.monto']).toBe('Máximo 2 decimales')
    expect(validarNegocio({ ...valido(), precios: [fila('X', '0')] })).toEqual({}) // gratis es válido
  })
})

describe('<BusinessForm />', () => {
  const llenar = async (u) => {
    await u.type(screen.getByLabelText('Nombre del negocio *'), 'Taller Don Pepe')
    await u.type(screen.getByLabelText('Descripción *'), 'Mecánica automotriz en general.')
    await u.type(screen.getByLabelText('Dirección *'), 'Calle Hidalgo 123')
    await u.type(screen.getByLabelText('Municipio *'), 'Sombrerete')
    await u.type(screen.getByLabelText('Estado *'), 'Zacatecas')
  }

  it('no envía un formulario vacío y muestra los errores junto a cada campo', async () => {
    const alEnviar = vi.fn()
    render(<BusinessForm tags={TAGS} onSubmit={alEnviar} textoEnviar="Publicar" />)
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(alEnviar).not.toHaveBeenCalled()
    expect(screen.getByText('Revisa los campos marcados en rojo.')).toBeInTheDocument()
    expect(screen.getByText('El nombre debe tener al menos 2 caracteres')).toBeInTheDocument()
    expect(screen.getByText(/Indica al menos un medio de contacto: teléfono o WhatsApp/)).toBeInTheDocument()
    expect(screen.getByText('Elige al menos una categoría')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre del negocio *')).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => expect(screen.getByLabelText('Nombre del negocio *')).toHaveFocus()) // el foco va al primer error (tras el siguiente frame)
  })

  it('limita a 4 categorías: la quinta queda deshabilitada hasta quitar una', async () => {
    render(<BusinessForm tags={TAGS} onSubmit={vi.fn()} />)
    for (const n of ['Mecánica', 'Comida', 'Hecho a mano', 'Tareas']) await userEvent.click(screen.getByRole('button', { name: n }))
    expect(screen.getByText('(4/4)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Servicios' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Tareas' }))
    expect(screen.getByText('(3/4)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Servicios' })).toBeEnabled()
  })

  it('envía el payload normalizado: teléfono vacío = null, precios con 2 decimales, filas vacías fuera', async () => {
    const alEnviar = vi.fn().mockResolvedValue()
    const u = userEvent.setup()
    render(<BusinessForm tags={TAGS} onSubmit={alEnviar} textoEnviar="Publicar" />)
    await llenar(u)
    await u.type(screen.getByLabelText('WhatsApp'), '433 123 4567')
    await u.click(screen.getByRole('button', { name: 'Mecánica' }))
    await u.click(screen.getByRole('button', { name: 'Agregar precio' }))
    await u.click(screen.getByRole('button', { name: 'Agregar precio' }))
    await u.click(screen.getByRole('button', { name: 'Agregar precio' }))
    const productos = screen.getAllByLabelText('Producto o servicio')
    const precios = screen.getAllByLabelText('Precio (MXN)')
    await u.type(productos[0], 'Afinación')
    await u.type(precios[0], '850')
    await u.type(productos[1], 'Frenos')
    await u.type(precios[1], '600.5')
    await u.click(screen.getAllByRole('checkbox', { name: 'Principal' })[1])
    // la tercera fila se deja vacía a propósito
    await u.click(screen.getByRole('button', { name: 'Publicar' }))

    expect(alEnviar).toHaveBeenCalledTimes(1)
    expect(alEnviar).toHaveBeenCalledWith({
      nombre_negocio: 'Taller Don Pepe',
      descripcion: 'Mecánica automotriz en general.',
      direccion: 'Calle Hidalgo 123',
      municipio: 'Sombrerete',
      estado: 'Zacatecas',
      telefono: null,
      whatsapp: '433 123 4567',
      tag_ids: [1],
      precios: [
        { descripcion: 'Afinación', monto: '850.00', es_principal: false },
        { descripcion: 'Frenos', monto: '600.50', es_principal: true },
      ],
    })
  })

  it('marcar un precio como principal desmarca los demás', async () => {
    const u = userEvent.setup()
    render(<BusinessForm tags={TAGS} onSubmit={vi.fn()} />)
    await u.click(screen.getByRole('button', { name: 'Agregar precio' }))
    await u.click(screen.getByRole('button', { name: 'Agregar precio' }))
    const [a, b] = screen.getAllByRole('checkbox', { name: 'Principal' })
    await u.click(a)
    await u.click(b)
    expect(a).not.toBeChecked()
    expect(b).toBeChecked()
  })

  it('un 422 del servidor se muestra en el campo correcto (en español) sin repetirlo arriba', async () => {
    const error422 = { response: { status: 422, data: { detail: [{ type: 'string_too_short', loc: ['body', 'nombre_negocio'], msg: 'x', ctx: { min_length: 2 } }] } } }
    const u = userEvent.setup()
    render(<BusinessForm negocio={{ ...valido(), precios: [], tags: [TAGS[0]] }} tags={TAGS} onSubmit={vi.fn().mockRejectedValue(error422)} textoEnviar="Guardar" />)
    await u.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Debe tener al menos 2 caracteres')).toBeInTheDocument()
    expect(screen.getAllByText('Debe tener al menos 2 caracteres')).toHaveLength(1)
    expect(screen.getByText('Revisa los campos marcados en rojo.')).toBeInTheDocument()
  })

  it('un error sin campo (p. ej. sin conexión) se muestra en el banner', async () => {
    const u = userEvent.setup()
    render(<BusinessForm negocio={{ ...valido(), precios: [], tags: [TAGS[0]] }} tags={TAGS} onSubmit={vi.fn().mockRejectedValue(new Error('Network Error'))} textoEnviar="Guardar" />)
    await u.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeInTheDocument()
  })

  it('precarga los datos del negocio al editar', () => {
    render(<BusinessForm negocio={{ ...valido(), precios: [{ id: 1, descripcion: 'Afinación', monto: 850, es_principal: true }], tags: [TAGS[0]] }} tags={TAGS} onSubmit={vi.fn()} />)
    expect(screen.getByLabelText('Nombre del negocio *')).toHaveValue('Taller Don Pepe')
    expect(screen.getByLabelText('Producto o servicio')).toHaveValue('Afinación')
    expect(screen.getByLabelText('Precio (MXN)')).toHaveValue('850')
    expect(screen.getByRole('checkbox', { name: 'Principal' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Mecánica' })).toHaveAttribute('aria-pressed', 'true')
  })
})
