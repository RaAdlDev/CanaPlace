import { describe, expect, it } from 'vitest'
import { parseApiError } from './errors'
import { enlaceTelefono, enlaceWhatsapp, formatoMoneda, formatoTelefono, pluralNegocios, pluralResenas, soloDigitos, telefonoValido } from './format'

describe('format', () => {
  it('da formato de pesos mexicanos', () => {
    expect(formatoMoneda(850)).toBe('$850.00')
    expect(formatoMoneda('600.5')).toBe('$600.50')
    expect(formatoMoneda(0)).toBe('$0.00')
    expect(formatoMoneda(1234.5)).toBe('$1,234.50')
  })

  it('arma enlaces de llamada y de WhatsApp (10 dígitos = México)', () => {
    expect(enlaceTelefono('4331234567')).toBe('tel:4331234567')
    expect(enlaceTelefono('+524331234567')).toBe('tel:+524331234567')
    expect(enlaceTelefono(null)).toBeNull()
    expect(enlaceWhatsapp('4331234567')).toBe('https://wa.me/524331234567')
    expect(enlaceWhatsapp('+52 433 123 4567')).toBe('https://wa.me/524331234567')
    expect(enlaceWhatsapp('+14155550123')).toBe('https://wa.me/14155550123') // otro país: no se toca
    expect(enlaceWhatsapp('4331234567', 'Hola, ¿qué tal?')).toBe('https://wa.me/524331234567?text=Hola%2C%20%C2%BFqu%C3%A9%20tal%3F')
    expect(enlaceWhatsapp('')).toBeNull()
  })

  it('formatea teléfonos para mostrarlos', () => {
    expect(formatoTelefono('4331234567')).toBe('433 123 4567')
    expect(formatoTelefono('+524331234567')).toBe('+52 433 123 4567')
    expect(formatoTelefono('12345678')).toBe('12345678')
    expect(formatoTelefono(null)).toBe('')
    expect(soloDigitos('(433) 123-4567')).toBe('4331234567')
  })

  it('valida teléfonos con la misma regla que el backend', () => {
    for (const bueno of ['4331234567', '+524331234567', '433 123 4567', '(433) 123-4567', '12345678']) expect(telefonoValido(bueno), bueno).toBe(true)
    for (const malo of ['', 'abc', '123', '1234567890123456', '43312345a7', '++5243312345']) expect(telefonoValido(malo), malo).toBe(false)
  })

  it('pluraliza', () => {
    expect(pluralNegocios(1)).toBe('1 negocio')
    expect(pluralNegocios(0)).toBe('0 negocios')
    expect(pluralResenas(1)).toBe('1 reseña')
    expect(pluralResenas(5)).toBe('5 reseñas')
  })
})

describe('parseApiError', () => {
  const err = (status, data) => ({ response: { status, data } })

  it('traduce errores de validación de FastAPI por campo', () => {
    const r = parseApiError(
      err(422, {
        detail: [
          { type: 'string_too_short', loc: ['body', 'nombre_negocio'], msg: 'x', ctx: { min_length: 2 } },
          { type: 'decimal_max_places', loc: ['body', 'precios', 0, 'monto'], msg: 'x', ctx: { decimal_places: 2 } },
          { type: 'too_long', loc: ['body', 'tag_ids'], msg: 'x', ctx: { max_length: 4 } },
          { type: 'missing', loc: ['body', 'email'], msg: 'Field required' },
        ],
      }),
    )
    expect(r.fields).toEqual({
      nombre_negocio: 'Debe tener al menos 2 caracteres',
      'precios.0.monto': 'Máximo 2 decimales',
      tag_ids: 'Puede tener como máximo 4 elemento(s)',
      email: 'Este campo es obligatorio',
    })
    expect(r.message).toBe('Debe tener al menos 2 caracteres')
    expect(r.status).toBe(422)
  })

  it('quita el prefijo "Value error," y detecta errores de correo', () => {
    const r = parseApiError(err(422, { detail: [{ type: 'value_error', loc: ['body'], msg: 'Value error, Indica al menos un medio de contacto' }, { type: 'value_error', loc: ['body', 'email'], msg: 'value is not a valid email address' }] }))
    expect(r.message).toBe('Indica al menos un medio de contacto') // error general (sin campo)
    expect(r.fields.email).toBe('Escribe un correo electrónico válido')
  })

  it('usa el detalle de texto de los errores HTTP', () => {
    expect(parseApiError(err(409, { detail: 'Ya existe una cuenta con ese correo' })).message).toBe('Ya existe una cuenta con ese correo')
    expect(parseApiError(err(404, { detail: 'Negocio no encontrado' })).status).toBe(404)
  })

  it('cubre fallos de red, archivos grandes y errores del servidor', () => {
    expect(parseApiError(new Error('Network Error')).message).toMatch(/No se pudo conectar/)
    expect(parseApiError(err(413, '<html>413</html>')).message).toMatch(/demasiado grandes/)
    expect(parseApiError(err(500, 'boom')).message).toMatch(/error inesperado/)
    expect(parseApiError(err(418, null)).message).toBe('No se pudo completar la acción')
  })
})
