import { auth, expect, leerEstado, PASSWORD, sesionPorApi, test } from './helpers'


const tokenApi = async (request, email) => (await (await request.post('/api/auth/login', { data: { email, password: PASSWORD } })).json()).access_token
const filas = (page) => page.getByTestId('fila')

test('el dueño edita su negocio: validación local, errores del servidor en el campo y guardado real', async ({ page }) => {
  const { pepe, negocioId } = leerEstado()
  await sesionPorApi(page, pepe.email)
  await page.goto('/mi-negocio')

  // el formulario llega precargado con los datos del servidor
  await expect(page.getByLabel('Nombre del negocio *')).toHaveValue('Taller Don Pepe')
  await expect(page.getByLabel('Municipio *')).toHaveValue('Sombrerete')
  await expect(page.getByLabel('Producto o servicio').nth(0)).toHaveValue('Afinación mayor')
  await expect(page.getByRole('checkbox', { name: 'Principal' }).nth(0)).toBeChecked()
  await expect(page.getByRole('button', { name: 'Mecánica', exact: true })).toHaveAttribute('aria-pressed', 'true')

  // sin ningún medio de contacto: error local, no se envía
  await page.getByLabel('Teléfono').fill('')
  await page.getByLabel('WhatsApp').fill('')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Indica al menos un medio de contacto: teléfono o WhatsApp')).toBeVisible()
  await page.getByLabel('Teléfono').fill('433 123 4567')

  // el servidor rechaza un campo (simulado): se traduce y se muestra bajo el campo correcto
  await page.route(`**/api/posts/${negocioId}`, (ruta) =>
    ruta.request().method() === 'PATCH'
      ? ruta.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ detail: [{ type: 'string_too_short', loc: ['body', 'nombre_negocio'], msg: 'String should have at least 2 characters', input: 'x', ctx: { min_length: 2 } }] }) })
      : ruta.continue(),
  )
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Debe tener al menos 2 caracteres')).toBeVisible()
  await expect(page.getByLabel('Nombre del negocio *')).toHaveAttribute('aria-invalid', 'true')

  // sin conexión
  await page.unroute(`**/api/posts/${negocioId}`)
  await page.route(`**/api/posts/${negocioId}`, (ruta) => (ruta.request().method() === 'PATCH' ? ruta.abort() : ruta.continue()))
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('No se pudo conectar con el servidor')).toBeVisible()
  await page.unroute(`**/api/posts/${negocioId}`)

  // guardado real: dirección nueva y un tercer precio gratuito
  await page.getByLabel('Dirección *').fill('Calle Hidalgo 123-A, Centro')
  await page.getByRole('button', { name: 'Agregar precio' }).click()
  await page.getByLabel('Producto o servicio').nth(2).fill('Revisión de frenos')
  await page.getByLabel('Precio (MXN)').nth(2).fill('0')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Cambios guardados')).toBeVisible()

  await page.goto(`/negocio/${negocioId}`)
  await expect(page.getByRole('complementary')).toContainText('Calle Hidalgo 123-A, Centro')
  await expect(page.locator('.lista-precios')).toContainText('Revisión de frenos')
  await expect(page.locator('.lista-precios')).toContainText('$0.00')
})

test('admin: negocios (paginar, filtrar por insignia, editar, quitar/otorgar insignia y eliminar)', async ({ page, request }) => {
  const { sa, negocioId } = leerEstado()
  await sesionPorApi(page, sa.email)
  await page.goto('/admin')
  await expect(page).toHaveURL('/admin/negocios')
  await expect(page.getByTestId('total-negocios-admin')).toHaveText('14 negocios')
  await expect(filas(page)).toHaveCount(10)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(filas(page)).toHaveCount(4)
  await page.getByRole('button', { name: 'Anterior' }).click()

  await page.getByLabel('Insignia', { exact: true }).selectOption('true')
  await expect(page.getByTestId('total-negocios-admin')).toHaveText('1 negocio')
  await page.getByLabel('Insignia', { exact: true }).selectOption('false')
  await expect(page.getByTestId('total-negocios-admin')).toHaveText('13 negocios')
  await page.getByLabel('Insignia', { exact: true }).selectOption('')

  // editar cualquier negocio desde un modal
  await page.getByLabel('Buscar', { exact: true }).fill('Taller')
  await expect(filas(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Editar Taller Don Pepe' }).click()
  const modal = page.getByRole('dialog', { name: 'Editar: Taller Don Pepe' })
  await expect(modal.getByLabel('Dirección *')).toHaveValue('Calle Hidalgo 123-A, Centro')
  await modal.getByLabel('Dirección *').fill('Calle Hidalgo 200, Centro')
  await modal.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Negocio actualizado')).toBeVisible()
  await expect(modal).toBeHidden()
  expect((await (await request.get(`/api/posts/${negocioId}`)).json()).direccion).toBe('Calle Hidalgo 200, Centro')

  // quitar y volver a otorgar la insignia
  await page.getByRole('button', { name: 'Quitar insignia a Taller Don Pepe' }).click()
  await expect(page.getByText('Insignia retirada')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Otorgar insignia a Taller Don Pepe' })).toBeVisible()
  expect((await (await request.get(`/api/posts/${negocioId}`)).json()).verificado).toBe(false)
  await page.getByRole('button', { name: 'Otorgar insignia a Taller Don Pepe' }).click()
  await expect(page.getByText('Insignia otorgada')).toBeVisible()

  // eliminar un negocio
  await page.getByLabel('Buscar', { exact: true }).fill('Clases de Matem')
  await page.getByRole('button', { name: 'Eliminar Clases de Matemáticas' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('Negocio eliminado')).toBeVisible()
  await page.getByLabel('Buscar', { exact: true }).fill('')
  await expect(page.getByTestId('total-negocios-admin')).toHaveText('13 negocios')
})

test('admin: usuarios (roles, reglas de borrado y eliminación en cascada)', async ({ page, request }) => {
  const { sa, semillas } = leerEstado()
  const token = await tokenApi(request, sa.email)
  const totalApi = (await (await request.get('/api/admin/usuarios', { params: { limit: 1 }, headers: auth(token) })).json()).total

  await sesionPorApi(page, sa.email)
  await page.goto('/admin/usuarios')
  await expect(page.getByTestId('total-usuarios-admin')).toHaveText(`${totalApi} usuarios`)
  await expect(page.getByRole('button', { name: 'Eliminar a Super Admin' })).toHaveCount(0) // nadie borra al super admin

  // promover a administrador (solo el super admin)
  await page.getByLabel('Buscar', { exact: true }).fill('ana@example.com')
  await expect(filas(page)).toHaveCount(1)
  await page.getByLabel('Rol de Ana López').selectOption('admin')
  await expect(page.getByText('Ana López ahora es administrador')).toBeVisible()
  await page.getByLabel('Buscar', { exact: true }).fill('')
  await page.getByLabel('Rol', { exact: true }).selectOption('admin')
  await expect(page.getByTestId('total-usuarios-admin')).toHaveText('1 usuario')
  await page.getByLabel('Rol', { exact: true }).selectOption('')

  // eliminar un usuario borra su negocio
  const victima = semillas[2] // Dueño 3
  await page.getByLabel('Buscar', { exact: true }).fill(victima.email)
  await page.getByRole('button', { name: 'Eliminar a Dueño 3' }).click()
  await expect(page.getByRole('dialog')).toContainText('su negocio')
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('Usuario eliminado')).toBeVisible()
  expect((await request.get(`/api/posts/${victima.id}`)).status()).toBe(404)
  await page.getByLabel('Buscar', { exact: true }).fill('')
  await expect(page.getByTestId('total-usuarios-admin')).toHaveText(`${totalApi - 1} usuarios`)
})

test('admin: categorías (editar, buscar por el nombre nuevo y eliminar sin borrar negocios)', async ({ page, request }) => {
  const { sa, negocioId } = leerEstado()
  await sesionPorApi(page, sa.email)
  await page.goto('/admin/etiquetas')
  await page.getByRole('button', { name: 'Editar Tareas' }).click()
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Tareas escolares')
  await page.getByRole('button', { name: 'Guardar categoría' }).click()
  await expect(page.getByText('Categoría actualizada')).toBeVisible()
  await expect(page.getByTestId('tag-admin').filter({ hasText: 'Tareas escolares' })).toBeVisible()
  expect((await (await request.get('/api/explore/', { params: { q: 'escolares' } })).json()).total).toBeGreaterThanOrEqual(1)

  // editar con un nombre que ya existe muestra el error del servidor
  await page.getByRole('button', { name: 'Editar Comida' }).click()
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('mecanica')
  await page.getByRole('button', { name: 'Guardar categoría' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Ya existe una etiqueta' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar edición' }).click()

  // eliminar "Servicios": se quita de los negocios, pero ellos siguen existiendo
  await page.getByRole('button', { name: 'Eliminar Servicios' }).click()
  await expect(page.getByRole('dialog')).toContainText('Los negocios no se eliminan')
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('Categoría eliminada')).toBeVisible()
  await expect(page.getByTestId('tag-admin').filter({ hasText: 'Servicios' })).toHaveCount(0)
  const pepe = await (await request.get(`/api/posts/${negocioId}`)).json()
  expect(pepe.tags.map((t) => t.nombre)).toEqual(['Mecánica'])
})

test('el dueño elimina su negocio desde su página pública y desde su panel', async ({ page, request }) => {
  const { semillas } = leerEstado()
  // desde la página pública del negocio (botones visibles solo para el dueño)
  const a = semillas[0]
  await sesionPorApi(page, a.email)
  await page.goto(`/negocio/${a.id}`)
  await page.getByTestId('herramientas-dueno').getByRole('button', { name: 'Eliminar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Sí, eliminar' }).click()
  await expect(page).toHaveURL('/mi-negocio')
  await expect(page.getByRole('heading', { name: 'Publica tu negocio gratis' })).toBeVisible()
  expect((await request.get(`/api/posts/${a.id}`)).status()).toBe(404)

  // desde "Mi negocio"
  const b = semillas[1]
  const p2 = await page.context().newPage()
  await sesionPorApi(p2, b.email)
  await p2.goto('/mi-negocio')
  await p2.getByRole('button', { name: 'Eliminar mi negocio' }).click()
  await p2.getByRole('dialog').getByRole('button', { name: 'Sí, eliminar' }).click()
  await expect(p2.getByRole('heading', { name: 'Publica tu negocio gratis' })).toBeVisible()
  expect((await request.get(`/api/posts/${b.id}`)).status()).toBe(404)
})
