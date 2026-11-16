import { auth, expect, leerEstado, nuevoContexto, PASSWORD, registrarPorApi, sesionPorApi, test } from './helpers'


const ANA = { nombre: 'Ana López', email: 'ana@example.com' }

test('detalle (público): galería, contacto, precios, QR y negocios similares', async ({ page }) => {
  const { negocioId } = leerEstado()
  await page.goto(`/negocio/${negocioId}`) // la URL que codifica el QR: el enlace directo funciona
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Taller Don Pepe')
  await expect(page.getByTestId('insignia-verificada')).toBeVisible()
  await expect(page.locator('.detalle-cabecera .pildora', { hasText: 'Mecánica' })).toBeVisible()

  // galería con la imagen ya optimizada (WebP de 1200 px)
  const imagen = page.getByTestId('galeria-imagen')
  await expect.poll(() => imagen.evaluate((i) => i.complete && i.naturalWidth)).toBe(1200)

  // contacto y dirección
  const lateral = page.getByRole('complementary', { name: 'Contacto y ubicación' })
  await expect(lateral).toContainText('Calle Hidalgo 123, Centro')
  await expect(lateral).toContainText('Sombrerete, Zacatecas')
  await expect(lateral).toContainText('433 123 4567')
  await expect(lateral.getByRole('link', { name: 'Llamar a Taller Don Pepe' })).toHaveAttribute('href', 'tel:4331234567')
  const wa = lateral.getByRole('link', { name: /WhatsApp a Taller Don Pepe/ })
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/524331234567\?text=/)
  await expect(wa).toHaveAttribute('target', '_blank')
  await expect(wa).toHaveAttribute('rel', /noopener/)
  await expect(lateral.getByRole('link', { name: /Ver en el mapa/ })).toHaveAttribute('href', /google\.com\/maps.*Sombrerete/)

  // precios
  const precios = page.locator('.lista-precios')
  await expect(precios).toContainText('Afinación mayor')
  await expect(precios).toContainText('$850.00')
  await expect(precios).toContainText('$600.50')
  await expect(precios.locator('.etiqueta-principal')).toHaveText('Principal')

  // el visitante anónimo no ve herramientas de dueño
  await expect(page.getByTestId('herramientas-dueno')).toHaveCount(0)
  await page.getByRole('button', { name: /Ver \/ Descargar código QR imprimible/ }).click()
  await expect(page.getByRole('dialog', { name: 'Código QR imprimible' })).toBeVisible()
  await page.keyboard.press('Escape')

  // recomendaciones por etiquetas en común
  const similares = page.locator('section', { has: page.getByRole('heading', { name: 'Negocios similares' }) })
  await expect(similares.getByTestId('tarjeta-negocio').first()).toBeVisible()
  const nombres = await similares.getByTestId('tarjeta-negocio').locator('h3').allInnerTexts()
  expect(nombres.join(' ')).not.toContain('Taller Don Pepe')
  expect(nombres.join(' ')).toMatch(/Mecánica Hermanos Ruiz|Lavado Rápido|Refaccionaria El Norte|Herrería San José|Barbería Don Chuy|Tapicería Ramírez/)
})

test('detalle: negocio inexistente y ruta desconocida', async ({ page }) => {
  await page.goto('/negocio/999999')
  await expect(page.getByRole('heading', { name: 'No encontrado' })).toBeVisible()
  await page.goto('/esta-ruta-no-existe')
  await expect(page.getByText('Esta página no existe')).toBeVisible()
})

test('reseñas: calificar de 1 a 5, editar, eliminar, una por usuario y el dueño no se califica', async ({ page, request, browser }) => {
  const { negocioId, pepe } = leerEstado()
  const url = `/negocio/${negocioId}`
  const cabecera = page.locator('.detalle-calificacion')

  // anónimo: invitación a iniciar sesión
  await page.goto(url)
  await expect(page.getByText('Aún no hay reseñas')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Inicia sesión' })).toBeVisible()

  // Ana se registra por la interfaz y vuelve a calificar
  await page.goto('/registro')
  await page.getByLabel('Nombre').fill(ANA.nombre)
  await page.getByLabel('Correo electrónico').fill(ANA.email)
  await page.getByLabel('Contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page).toHaveURL('/')
  await page.goto(url)

  await page.getByRole('button', { name: 'Publicar reseña' }).click()
  await expect(page.getByText('Elige de 1 a 5 estrellas')).toBeVisible()
  await page.getByRole('radio', { name: '5 estrellas' }).click()
  await page.getByLabel('Comentario (opcional)').fill('Excelente servicio, muy honestos.')
  await page.getByRole('button', { name: 'Publicar reseña' }).click()
  await expect(page.getByText('¡Gracias por tu reseña!')).toBeVisible()
  await expect(page.getByTestId('resena')).toHaveCount(1)
  await expect(page.getByTestId('resena')).toContainText('Ana López')
  await expect(page.getByTestId('resena')).toContainText('Excelente servicio, muy honestos.')
  await expect(page.getByTestId('resena')).toContainText('Tú')
  await expect(cabecera.getByText('5.0 / 5 · 1 reseña')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publicar reseña' })).toHaveCount(0) // una por usuario
  expect((await (await request.get(`/api/posts/${negocioId}`)).json()).promedio_estrellas).toBe(5)

  // editar
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Editar tu reseña' })).toBeVisible()
  await page.getByRole('radio', { name: '4 estrellas' }).click()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Reseña actualizada')).toBeVisible()
  await expect(cabecera.getByText('4.0 / 5 · 1 reseña')).toBeVisible()

  // eliminar: el promedio vuelve a cero y el formulario reaparece
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('Reseña eliminada')).toBeVisible()
  await expect(page.getByText('Aún no hay reseñas')).toBeVisible()
  await expect(cabecera.getByText('Sin reseñas aún')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publicar reseña' })).toBeVisible()

  // vuelve a calificar (queda 5 estrellas para los siguientes tests)
  await page.getByRole('radio', { name: '5 estrellas' }).click()
  await page.getByRole('button', { name: 'Publicar reseña' }).click()
  await expect(cabecera.getByText('5.0 / 5 · 1 reseña')).toBeVisible()

  // el dueño ve sus herramientas y no puede calificarse
  const dueno = await nuevoContexto(browser)
  const p2 = await dueno.newPage()
  await sesionPorApi(p2, pepe.email)
  await p2.goto(url)
  await expect(p2.getByText('No puedes calificar tu propio negocio')).toBeVisible()
  await expect(p2.getByTestId('herramientas-dueno')).toBeVisible()
  await expect(p2.getByRole('link', { name: 'Editar' })).toHaveAttribute('href', '/mi-negocio')
  await dueno.close()
})

test('reseñas: paginadas y moderadas por el administrador', async ({ page, request }) => {
  const { negocioId, sa } = leerEstado()
  // 6 reseñas más (de 5 por página): se crean por la API con usuarios nuevos
  for (let i = 1; i <= 6; i++) {
    const token = await registrarPorApi(request, `Cliente ${i}`, `cliente${i}@example.com`)
    const r = await request.post(`/api/posts/${negocioId}/resenas`, { data: { estrellas: 3 + (i % 3), comentario: `Comentario ${i}` }, headers: auth(token) })
    expect(r.status()).toBe(201)
  }
  await sesionPorApi(page, sa.email)
  await page.goto(`/negocio/${negocioId}`)
  await expect(page.getByTestId('resena')).toHaveCount(5)
  await expect(page.getByText('Página 1 de 2')).toBeVisible()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByTestId('resena')).toHaveCount(2)

  // el admin puede eliminar la de cualquiera (moderación) y se recalcula el promedio
  const antes = (await (await request.get(`/api/posts/${negocioId}`)).json())
  await page.getByRole('button', { name: 'Eliminar (moderación)' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('Reseña eliminada')).toBeVisible()
  const despues = (await (await request.get(`/api/posts/${negocioId}`)).json())
  expect(despues.total_resenas).toBe(antes.total_resenas - 1)
})

test('inicio: con reseñas aparece "Mejor calificados" y el carrusel responde', async ({ page }) => {
  await page.goto('/')
  const seccion = page.locator('section', { has: page.getByRole('heading', { name: 'Mejor calificados' }) })
  await expect(seccion).toBeVisible()
  await expect(seccion.getByTestId('tarjeta-negocio').first()).toContainText('Taller Don Pepe')
  await expect(seccion.getByTestId('tarjeta-negocio').first()).toContainText('/ 5')
  await seccion.getByRole('button', { name: 'Mejor calificados: siguiente' }).click() // no debe lanzar errores
})
