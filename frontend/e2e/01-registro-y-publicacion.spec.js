import { cerrarSesion, expect, FOTO_GRANDE, FOTO_PNG, guardarEstado, leerEstado, loginPorUI, NO_ES_IMAGEN, PASSWORD, registrarPorUI, sesionPorApi, test } from './helpers'


const SA = { nombre: 'Super Admin', email: 'superadmin@example.com' }
const PEPE = { nombre: 'Pepe Ramírez', email: 'pepe@example.com' }
const TAGS = [['Mecánica', '🔧'], ['Comida', '🍽️'], ['Hecho a mano', '🧶'], ['Tareas', '📚'], ['Servicios', '🛠️']]

test('el registro valida los datos antes de enviar', async ({ page }) => {
  await page.goto('/registro')
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page.getByText('Escribe tu nombre (mínimo 2 caracteres)')).toBeVisible()
  await expect(page.getByText('Escribe un correo electrónico válido')).toBeVisible()
  await expect(page.getByText('La contraseña debe tener al menos 8 caracteres')).toBeVisible()
  await page.getByLabel('Contraseña').fill('corta')
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page.getByText('La contraseña debe tener al menos 8 caracteres')).toBeVisible()
})

test('el primer usuario registrado es super administrador', async ({ page }) => {
  await registrarPorUI(page, SA)
  await expect(page).toHaveURL('/')
  await expect(page.getByText('¡Bienvenido a CanaPlace, Super Admin!')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Administración' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Métricas' })).toBeVisible()
  guardarEstado({ sa: { ...SA, password: PASSWORD } })
})

test('no se puede registrar un correo repetido y el login valida credenciales', async ({ page }) => {
  await registrarPorUI(page, { nombre: 'Otra Persona', email: SA.email.toUpperCase() })
  await expect(page.getByRole('alert').filter({ hasText: 'Ya existe una cuenta con ese correo' })).toBeVisible()
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(SA.email)
  await page.getByLabel('Contraseña').fill('contraseña-equivocada')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText('Correo o contraseña incorrectos')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('el super admin crea las categorías (y no puede duplicarlas)', async ({ page }) => {
  await sesionPorApi(page, SA.email)
  await page.goto('/admin/etiquetas')
  await expect(page.getByText('Aún no hay categorías. Crea la primera arriba.')).toBeVisible()
  for (const [nombre, icono] of TAGS) {
    await page.getByLabel('Nombre de la categoría').fill(nombre)
    await page.getByLabel('Icono (emoji)').fill(icono)
    await page.getByRole('button', { name: 'Crear categoría' }).click()
    await expect(page.getByTestId('tag-admin').filter({ hasText: nombre })).toBeVisible()
  }
  await expect(page.getByTestId('tag-admin')).toHaveCount(5)
  // duplicada, sin importar acentos ni mayúsculas
  await page.getByLabel('Nombre de la categoría').fill('mecanica')
  await page.getByRole('button', { name: 'Crear categoría' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Ya existe una etiqueta' })).toBeVisible()
  await expect(page.getByTestId('tag-admin')).toHaveCount(5)
})

test('un emprendedor publica su negocio desde "Publica tu negocio gratis"', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero').getByRole('link', { name: 'Publica tu negocio gratis' }).click()
  await expect(page).toHaveURL(/\/registro/)
  await page.getByLabel('Nombre').fill(PEPE.nombre)
  await page.getByLabel('Correo electrónico').fill(PEPE.email)
  await page.getByLabel('Contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  // tras registrarse vuelve a donde iba: el formulario de publicación
  await expect(page).toHaveURL('/mi-negocio')
  await expect(page.getByRole('heading', { name: 'Publica tu negocio gratis' })).toBeVisible()

  // 1) validaciones del formulario (en español, junto a cada campo)
  await page.getByRole('button', { name: 'Publicar mi negocio' }).click()
  await expect(page.getByText('Revisa los campos marcados en rojo.')).toBeVisible()
  await expect(page.getByText('El nombre debe tener al menos 2 caracteres')).toBeVisible()
  await expect(page.getByText('La descripción debe tener al menos 10 caracteres')).toBeVisible()
  await expect(page.getByText('Indica al menos un medio de contacto')).toBeVisible()
  await expect(page.getByText('Elige al menos una categoría')).toBeVisible()

  // 2) datos
  await page.getByLabel('Nombre del negocio *').fill('Taller Don Pepe')
  await page.getByLabel('Descripción *').fill('Mecánica automotriz en general: afinaciones, frenos y suspensión.')
  await page.getByLabel('Dirección *').fill('Calle Hidalgo 123, Centro')
  await page.getByLabel('Municipio *').fill('Sombrerete')
  await page.getByLabel('Estado *').fill('Zacatecas')
  await page.getByLabel('Teléfono').fill('abc')
  await page.getByLabel('WhatsApp').fill('433 123 4567')
  await page.getByRole('button', { name: 'Publicar mi negocio' }).click()
  await expect(page.getByText('Teléfono inválido')).toBeVisible()
  await page.getByLabel('Teléfono').fill('433 123 4567')

  // 3) categorías: máximo 4
  for (const n of ['Mecánica', 'Servicios', 'Tareas', 'Comida']) await page.getByRole('button', { name: n, exact: true }).click()
  await expect(page.getByText('(4/4)')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hecho a mano', exact: true })).toBeDisabled() // la 5.ª está bloqueada
  await page.getByRole('button', { name: 'Tareas', exact: true }).click()
  await page.getByRole('button', { name: 'Comida', exact: true }).click()
  await expect(page.getByText('(2/4)')).toBeVisible()

  // 4) precios: uno principal aunque no sea el más bajo
  await page.getByRole('button', { name: 'Agregar precio' }).click()
  await page.getByRole('button', { name: 'Agregar precio' }).click()
  await page.getByLabel('Producto o servicio').nth(0).fill('Afinación mayor')
  await page.getByLabel('Precio (MXN)').nth(0).fill('850')
  await page.getByRole('checkbox', { name: 'Principal' }).nth(0).check()
  await page.getByLabel('Producto o servicio').nth(1).fill('Cambio de frenos')
  await page.getByLabel('Precio (MXN)').nth(1).fill('abc')
  await page.getByRole('button', { name: 'Publicar mi negocio' }).click()
  await expect(page.getByText('Escribe un monto válido')).toBeVisible()
  await page.getByLabel('Precio (MXN)').nth(1).fill('600.5')
  await page.getByRole('checkbox', { name: 'Principal' }).nth(1).check() // marcar otro desmarca el anterior
  await expect(page.getByRole('checkbox', { name: 'Principal' }).nth(0)).not.toBeChecked()
  await page.getByRole('checkbox', { name: 'Principal' }).nth(0).check()

  await page.getByRole('button', { name: 'Publicar mi negocio' }).click()
  await expect(page.getByText('¡Tu negocio ya está publicado!')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Mi negocio', exact: true })).toBeVisible()
  await expect(page.getByTestId('pendiente-verificacion')).toBeVisible()

  const href = await page.getByRole('link', { name: 'Ver mi página pública' }).getAttribute('href')
  guardarEstado({ pepe: { ...PEPE, password: PASSWORD }, negocioId: Number(href.split('/').pop()) })
})

test('subir fotos (se comprimen en el servidor), eliminarlas y ver el QR imprimible', async ({ page }) => {
  const { pepe, negocioId } = leerEstado()
  await sesionPorApi(page, pepe.email)
  await page.goto('/mi-negocio')

  // un archivo que no es imagen se rechaza con un mensaje claro
  await page.getByTestId('entrada-fotos').setInputFiles(NO_ES_IMAGEN)
  await expect(page.getByRole('alert').filter({ hasText: 'no es una imagen válida' })).toBeVisible()

  await page.getByTestId('entrada-fotos').setInputFiles([FOTO_GRANDE, FOTO_PNG])
  await expect(page.locator('.imagenes-lista img')).toHaveCount(2)
  await expect(page.getByText('2 de 8 fotos')).toBeVisible()

  // el servidor la redujo a 1200 px de ancho y la convirtió a WebP
  const detalle = await (await page.request.get(`/api/posts/${negocioId}`)).json()
  const original = detalle.imagenes[0]
  const respuesta = await page.request.get(original.url)
  expect(respuesta.headers()['content-type']).toBe('image/webp')
  const ancho = await page.evaluate(
    (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth); i.src = u }),
    original.url,
  )
  expect(ancho).toBe(1200)

  await page.getByRole('button', { name: 'Eliminar foto 2' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('Foto eliminada')).toBeVisible()
  await expect(page.locator('.imagenes-lista img')).toHaveCount(1)

  // QR: imagen cargada, descarga y diseño de impresión
  await page.getByRole('button', { name: 'Código QR' }).first().click()
  const modal = page.getByRole('dialog', { name: 'Código QR imprimible' })
  await expect(modal).toBeVisible()
  const qr = modal.getByRole('img', { name: /Código QR del perfil de Taller Don Pepe/ })
  await expect.poll(() => qr.evaluate((i) => i.complete && i.naturalWidth > 100)).toBe(true)
  await expect(modal.getByRole('link', { name: 'Descargar PNG' })).toHaveAttribute('href', new RegExp(`/api/posts/${negocioId}/qr\\?descargar=true`))
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.navbar')).toBeHidden() // al imprimir solo queda el QR
  await expect(modal.locator('.qr-imprimible')).toBeVisible()
  await expect(modal.getByRole('button', { name: 'Imprimir' })).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()
})

test('cerrar sesión y volver a entrar mantiene al dueño en su panel', async ({ page }) => {
  const { pepe } = leerEstado()
  await loginPorUI(page, pepe.email, pepe.password, '/mi-negocio') // ruta protegida -> login -> vuelve
  await expect(page).toHaveURL('/mi-negocio')
  await expect(page.getByRole('heading', { name: 'Mi negocio', exact: true })).toBeVisible()
  await cerrarSesion(page)
  await page.goto('/mi-negocio')
  await expect(page).toHaveURL(/\/login/)
})
