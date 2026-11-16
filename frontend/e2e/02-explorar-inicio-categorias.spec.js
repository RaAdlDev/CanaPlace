import { crearNegocioPorApi, expect, guardarEstado, leerEstado, nuevoContexto, registrarPorApi, sesionPorApi, test } from './helpers'


// [nombre, categorías, municipio, estado, precio]
const SEMILLAS = [
  ['Tacos Doña Lupe', ['Comida'], 'Sombrerete', 'Zacatecas', ['Taco de pastor', 15]],
  ['Mecánica Hermanos Ruiz', ['Mecánica'], 'Fresnillo', 'Zacatecas', ['Cambio de aceite', 450]],
  ['Artesanías La Cañada', ['Hecho a mano'], 'Sombrerete', 'Zacatecas', ['Bordado artesanal', 300]],
  ['Pastelería Dulce Hogar', ['Comida'], 'Fresnillo', 'Zacatecas', ['Pastel de tres leches', 380]],
  ['Barbería Don Chuy', ['Servicios'], 'Durango', 'Durango', ['Corte clásico', 120]],
  ['Tareas Express', ['Tareas'], 'Sombrerete', 'Zacatecas', ['Hora de asesoría', 80]],
  ['Taquería La Esquina', ['Comida'], 'Durango', 'Durango', ['Orden de tacos', 70]],
  ['Herrería San José', ['Servicios', 'Hecho a mano'], 'Fresnillo', 'Zacatecas', null],
  ['Refaccionaria El Norte', ['Mecánica'], 'Durango', 'Durango', null],
  ['Fonda Doña Mary', ['Comida'], 'Jerez', 'Zacatecas', ['Comida corrida', 85]],
  ['Tapicería Ramírez', ['Hecho a mano', 'Servicios'], 'Jerez', 'Zacatecas', null],
  ['Lavado Rápido', ['Servicios', 'Mecánica'], 'Sombrerete', 'Zacatecas', ['Lavado completo', 100]],
  ['Clases de Matemáticas', ['Tareas'], 'Fresnillo', 'Zacatecas', ['Clase particular', 90]],
]

const total = async (request, params) => (await (await request.get('/api/explore/', { params })).json()).total
const totalUI = async (page) => Number((await page.getByTestId('total-resultados').innerText()).match(/\d+/)[0])
const cards = (page) => page.getByTestId('tarjeta-negocio')

test('siembra de 13 negocios más por la API', async ({ request }) => {
  const tags = Object.fromEntries((await (await request.get('/api/categories/')).json()).map((t) => [t.nombre, t.id]))
  const semillas = []
  for (const [i, [nombre, cats, municipio, estado, precio]] of SEMILLAS.entries()) {
    const email = `semilla${i + 1}@example.com`
    const token = await registrarPorApi(request, `Dueño ${i + 1}`, email)
    const n = await crearNegocioPorApi(request, token, {
      nombre_negocio: nombre,
      descripcion: `${nombre}: servicio de calidad para la comunidad de ${municipio}.`,
      direccion: `Calle ${i + 10} #${i + 100}, Centro`,
      municipio,
      estado,
      telefono: '4331230000',
      tag_ids: cats.map((c) => tags[c]),
      precios: precio ? [{ descripcion: precio[0], monto: precio[1] }] : [],
    })
    semillas.push({ email, nombre, id: n.id })
  }
  guardarEstado({ semillas, tags })
  expect(await total(request, {})).toBe(14)
})

test('explorar: 14 negocios, paginación de 12 en 12', async ({ page }) => {
  await page.goto('/explorar')
  await expect(page.getByTestId('total-resultados')).toHaveText('14 negocios encontrados')
  await expect(cards(page)).toHaveCount(12)
  await expect(page.getByText('Página 1 de 2')).toBeVisible()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(cards(page)).toHaveCount(2)
  await expect(page.getByText('Página 2 de 2')).toBeVisible()
  await page.getByRole('button', { name: 'Anterior' }).click()
  await expect(cards(page)).toHaveCount(12)
  await expect(page).not.toHaveURL(/page=/)
})

test('explorar: búsqueda en tiempo real, sin acentos, y estado vacío', async ({ page, request }) => {
  await page.goto('/explorar')
  const buscar = page.getByLabel('Buscar negocios')
  await buscar.fill('taller')
  await expect(page).toHaveURL(/q=taller/)
  await expect(page.getByTestId('total-resultados')).toHaveText('1 negocio encontrado')
  await expect(cards(page).first()).toContainText('Taller Don Pepe')

  await buscar.fill('mecanica') // sin acento: encuentra "Mecánica" (categoría) y nombres
  const esperados = await total(request, { q: 'mecanica' })
  expect(esperados).toBeGreaterThanOrEqual(4)
  await expect(page.getByTestId('total-resultados')).toContainText(`${esperados} negocios`)

  await buscar.fill('afinacion') // platillo/servicio: busca también en la descripción de los precios
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page).first()).toContainText('Taller Don Pepe')

  await buscar.fill('zzzzzz')
  await expect(page.getByText('No encontramos negocios con esos filtros')).toBeVisible()
  await page.getByRole('button', { name: 'limpia los filtros' }).click()
  await expect(page.getByTestId('total-resultados')).toHaveText('14 negocios encontrados')
  await expect(buscar).toHaveValue('')
})

test('explorar: la tarjeta muestra insignia, etiquetas, dirección, contacto, estrellas y el precio correcto', async ({ page }) => {
  await page.goto('/explorar?q=taller')
  const pepe = cards(page).first()
  await expect(pepe.locator('.pildora', { hasText: 'Mecánica' })).toBeVisible()
  await expect(pepe.locator('.pildora', { hasText: 'Servicios' })).toBeVisible()
  await expect(pepe.locator('.pildora', { hasText: 'Comida' })).toHaveCount(0)
  await expect(pepe).toContainText('Calle Hidalgo 123, Centro, Sombrerete, Zacatecas')
  await expect(pepe).toContainText('$850.00') // el marcado como principal (aunque hay uno más barato)
  await expect(pepe).toContainText('Afinación mayor')
  await expect(pepe).toContainText('Sin reseñas aún')
  await expect(pepe.getByRole('link', { name: 'Llamar a Taller Don Pepe' })).toHaveAttribute('href', 'tel:4331234567')
  await expect(pepe.getByRole('link', { name: /WhatsApp a Taller Don Pepe/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/524331234567/)
  await expect(pepe.locator('img')).toHaveAttribute('src', /\/media\/negocios\/\d+\/.+_thumb\.webp/) // miniatura optimizada

  await page.goto('/explorar?q=tareas express')
  await expect(cards(page).first()).toContainText('$80.00') // un solo precio: se muestra ese
  await page.goto('/explorar?q=herreria')
  await expect(cards(page).first()).toContainText('Precio a consultar') // sin precios
})

test('explorar: filtros por categoría (múltiple) y por zona, iguales a lo que devuelve la API', async ({ page, request }) => {
  const { tags } = leerEstado()
  await page.goto('/explorar')
  await page.getByRole('button', { name: 'Mecánica', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`tag=${tags['Mecánica']}`))
  await expect.poll(() => totalUI(page)).toBe(await total(request, { tag: tags['Mecánica'] }))
  await expect(page.getByRole('button', { name: 'Mecánica', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Comida', exact: true }).click() // 2 categorías: coincide con cualquiera
  const union = await (await request.get(`/api/explore/?tag=${tags['Mecánica']}&tag=${tags['Comida']}`)).json() // la API espera tag=1&tag=2
  await expect.poll(() => totalUI(page)).toBe(union.total)

  await page.getByRole('button', { name: 'Comida', exact: true }).click()
  await page.getByRole('button', { name: 'Mecánica', exact: true }).click()
  await expect(page.getByTestId('total-resultados')).toHaveText('14 negocios encontrados')

  // zona: municipio + estado
  const zona = page.getByLabel('Zona', { exact: true })
  await expect(zona.locator('option')).toContainText(['Todas las zonas', 'Durango, Durango (3)', 'Fresnillo, Zacatecas (4)', 'Jerez, Zacatecas (2)', 'Sombrerete, Zacatecas (5)'])
  await zona.selectOption('Fresnillo, Zacatecas')
  await expect(page).toHaveURL(/zona=Fresnillo/)
  await expect(page.getByTestId('total-resultados')).toHaveText('4 negocios encontrados')
  for (const c of await cards(page).all()) await expect(c).toContainText('Fresnillo, Zacatecas')
})

test('explorar: ordenar por calificación y "más cercanos" (primero tu zona, luego el resto)', async ({ page }) => {
  await page.goto('/explorar')
  const orden = page.getByLabel('Ordenar por')
  await expect(page.locator('#filtro-orden option[value=cercania]')).toHaveAttribute('disabled', '') // requiere zona
  const respuesta = page.waitForResponse((r) => r.url().includes('ordenar_por=calificacion') && r.status() === 200)
  await orden.selectOption('calificacion')
  await respuesta
  await expect(page).toHaveURL(/orden=calificacion/)

  await page.getByLabel('Zona', { exact: true }).selectOption('Durango, Durango')
  await expect(page.getByTestId('total-resultados')).toHaveText('3 negocios encontrados') // por defecto filtra solo esa zona
  await orden.selectOption('cercania')
  await page.getByLabel('Solo mostrar esta zona').uncheck()
  await expect(page.getByTestId('total-resultados')).toContainText('14 negocios encontrados')
  await expect(page.getByTestId('total-resultados')).toContainText('primero los de tu zona')
  await expect(page).toHaveURL(/solo=0/)
  const primeras = await cards(page).evaluateAll((els) => els.slice(0, 3).map((e) => e.textContent))
  for (const t of primeras) expect(t).toContain('Durango, Durango')

  // al quitar la zona, "más cercanos" deja de aplicar
  await page.getByLabel('Zona', { exact: true }).selectOption('')
  await expect(orden).toHaveValue('fecha')
  await expect(page).not.toHaveURL(/orden=cercania/)
})

test('explorar: los filtros viven en la URL (recargar, atrás y limpiar)', async ({ page, request }) => {
  const { tags } = leerEstado()
  const comida = await total(request, { tag: tags['Comida'] })
  await page.goto('/explorar')
  await page.getByRole('button', { name: 'Comida', exact: true }).click()
  await expect(page).toHaveURL(/tag=\d+/)
  await expect.poll(() => totalUI(page)).toBe(comida)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Comida', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => totalUI(page)).toBe(comida)

  await page.goBack()
  await expect(page).toHaveURL(/\/explorar$/)
  await expect(page.getByTestId('total-resultados')).toHaveText('14 negocios encontrados')
  await page.goForward()
  await expect(page.getByRole('button', { name: 'Comida', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(page).toHaveURL(/\/explorar$/)
})

test('categorías: cuadrícula con conteo y acceso directo a Explorar con la etiqueta preseleccionada', async ({ page, request }) => {
  const { tags } = leerEstado()
  await page.goto('/categorias')
  await expect(page.getByTestId('categoria')).toHaveCount(5)
  const mecanica = page.getByTestId('categoria').filter({ hasText: 'Mecánica' })
  const n = await total(request, { tag: tags['Mecánica'] })
  await expect(mecanica).toContainText(`${n} emprendedores activos`)
  await expect(mecanica).toContainText('🔧')
  await mecanica.click()
  await expect(page).toHaveURL(`/explorar?tag=${tags['Mecánica']}`)
  await expect(page.getByRole('button', { name: 'Mecánica', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => totalUI(page)).toBe(n)
})

test('inicio: hero, buscador rápido, banner de confianza y sin destacados mientras nadie esté verificado', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El directorio digital gratuito para pequeños y medianos emprendedores de la zona')
  await expect(page.getByRole('heading', { name: '100% gratuito' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sin intermediarios ni pagos en línea' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Destacados locales' })).toHaveCount(0)
  await expect(page.getByText('Todavía no hay negocios destacados')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Explora por categoría' })).toBeVisible()

  await page.getByLabel('¿Qué estás buscando?').fill('tacos')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page).toHaveURL(/\/explorar\?q=tacos/)
  await expect(cards(page).filter({ hasText: 'Tacos Doña Lupe' })).toBeVisible() // la búsqueda también encuentra "orden de tacos" en otras taquerías
})

test('el admin otorga la insignia y el negocio pasa a "Destacados locales"', async ({ page, browser }) => {
  const { sa } = leerEstado()
  await sesionPorApi(page, sa.email)
  await page.goto('/admin/negocios')
  await page.getByLabel('Buscar', { exact: true }).fill('Taller')
  await expect(page.getByTestId('total-negocios-admin')).toHaveText('1 negocio')
  await page.getByRole('button', { name: 'Otorgar insignia a Taller Don Pepe' }).click()
  await expect(page.getByText('Insignia otorgada')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Quitar insignia a Taller Don Pepe' })).toBeVisible()

  const anonimo = await (await nuevoContexto(browser)).newPage()
  await anonimo.goto('/')
  const seccion = anonimo.locator('section', { has: anonimo.getByRole('heading', { name: 'Destacados locales' }) })
  await expect(seccion.getByTestId('tarjeta-negocio')).toHaveCount(1)
  await expect(seccion.getByTestId('insignia-verificada')).toBeVisible()
  await expect(anonimo.getByRole('heading', { name: 'Últimos verificados' })).toBeVisible()
  await anonimo.context().close()
})
