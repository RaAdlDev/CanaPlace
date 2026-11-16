import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, leerEstado, sesionPorApi, test } from './helpers'

const CAPTURAS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'screenshots')
fs.mkdirSync(CAPTURAS, { recursive: true })

const VIEWPORTS = [
  { nombre: 'movil', width: 360, height: 740 },
  { nombre: 'tablet', width: 768, height: 1024 },
  { nombre: 'escritorio', width: 1280, height: 800 },
]

const medidas = (page) => page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, ventana: document.documentElement.clientWidth }))
async function revisar(page, vp, nombre, ruta) {
  await page.goto(ruta)
  await page.waitForLoadState('networkidle')
  if (ruta.includes('metricas')) await page.waitForTimeout(1800) // animación de las gráficas
  const { ancho, ventana } = await medidas(page)
  expect(ancho, `${vp.nombre} ${ruta}: la página se desborda horizontalmente (${ancho}px > ${ventana}px)`).toBeLessThanOrEqual(ventana)
  await page.screenshot({ path: path.join(CAPTURAS, `${vp.nombre}-${nombre}.png`), fullPage: true })
}
const columnas = (page, selector) => page.locator(selector).evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().left))).size)

for (const vp of VIEWPORTS) {
  test.describe(`${vp.nombre} (${vp.width}px)`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } })

    test('ninguna vista se desborda horizontalmente (con capturas)', async ({ page }) => {
      const { negocioId, pepe, sa } = leerEstado()
      for (const [nombre, ruta] of [
        ['inicio', '/'], ['explorar', '/explorar'], ['categorias', '/categorias'], ['detalle', `/negocio/${negocioId}`],
        ['login', '/login'], ['registro', '/registro'],
      ]) await revisar(page, vp, nombre, ruta)

      const dueno = await page.context().newPage()
      await sesionPorApi(dueno, pepe.email)
      await revisar(dueno, vp, 'mi-negocio', '/mi-negocio')

      const admin = await page.context().newPage()
      await sesionPorApi(admin, sa.email)
      for (const [nombre, ruta] of [['admin-negocios', '/admin/negocios'], ['admin-usuarios', '/admin/usuarios'], ['admin-etiquetas', '/admin/etiquetas'], ['admin-metricas', '/admin/metricas']]) {
        await revisar(admin, vp, nombre, ruta)
      }
    })

    test('barra de navegación: menú hamburguesa en pantallas chicas y enlaces visibles en grandes', async ({ page }) => {
      await page.goto('/')
      const toggle = page.locator('.nav-toggle')
      if (vp.width < 960) {
        await expect(toggle).toBeVisible()
        await expect(page.locator('.nav-links')).toBeHidden()
        const caja = await toggle.boundingBox()
        expect(caja.width).toBeGreaterThanOrEqual(44) // objetivo táctil cómodo
        expect(caja.height).toBeGreaterThanOrEqual(44)
        await toggle.click()
        const menu = page.locator('#menu-movil')
        await expect(menu).toBeVisible()
        await expect(menu.getByRole('link', { name: 'Publica tu negocio gratis' })).toBeVisible()
        await menu.getByRole('link', { name: 'Explorar' }).click()
        await expect(page).toHaveURL(/\/explorar/)
        await expect(menu).toBeHidden() // se cierra al navegar
      } else {
        await expect(toggle).toBeHidden()
        await expect(page.locator('.nav-links')).toBeVisible()
        await expect(page.locator('.nav-acciones').getByRole('link', { name: 'Publica tu negocio gratis' })).toBeVisible()
      }
    })

    test('inicio: el hero y sus botones caben y son táctiles', async ({ page }) => {
      await page.goto('/')
      const cta = page.locator('.hero').getByRole('link', { name: 'Publica tu negocio gratis' })
      const caja = await cta.boundingBox()
      expect(caja.height).toBeGreaterThanOrEqual(44)
      expect(caja.x + caja.width).toBeLessThanOrEqual(vp.width)
      await expect(page.getByLabel('¿Qué estás buscando?')).toBeVisible()
      await expect(page.locator('.carrusel-flechas').first()).toHaveCSS('display', vp.width >= 800 ? 'flex' : 'none')
      await expect(page.locator('.confianza-grid')).toHaveCSS('grid-template-columns', vp.width >= 800 ? /^\d+(\.\d+)?px \d+(\.\d+)?px \d+(\.\d+)?px$/ : /^\d+(\.\d+)?px$/)
    })

    test('explorar: cuadrícula de 1, 2 o 4 columnas y filtros plegables o fijos según el ancho', async ({ page }) => {
      await page.goto('/explorar')
      await expect(page.getByTestId('tarjeta-negocio').first()).toBeVisible()
      expect(await columnas(page, '[data-testid=tarjeta-negocio]')).toBe(vp.width < 560 ? 1 : vp.width < 1000 ? 2 : 4)

      const toggle = page.locator('.filtros-toggle')
      const panel = page.locator('#filtros-panel')
      if (vp.width < 1024) {
        await expect(toggle).toBeVisible()
        await expect(panel).toBeHidden()
        await toggle.click()
        await expect(panel).toBeVisible()
        await expect(page.getByLabel('Zona', { exact: true })).toBeVisible()
        await expect(page.getByRole('button', { name: 'Comida', exact: true })).toBeVisible()
        await toggle.click()
        await expect(panel).toBeHidden()
      } else {
        await expect(toggle).toBeHidden()
        await expect(panel).toBeVisible()
        await expect(page.locator('.filtros')).toHaveCSS('position', 'sticky') // fija en pantallas grandes
        await page.evaluate(() => window.scrollTo(0, 500))
        await page.waitForTimeout(200)
        const caja = await page.locator('.filtros').boundingBox()
        expect(caja.y).toBeGreaterThan(55)
        expect(caja.y).toBeLessThan(95) // se queda pegada bajo la barra de navegación
      }
      // la búsqueda siempre es visible y usable
      await expect(page.getByLabel('Buscar negocios')).toBeVisible()
    })

    test('detalle: galería, contacto (a la derecha en grande, debajo en chico) y modal del QR', async ({ page }) => {
      const { negocioId } = leerEstado()
      await page.goto(`/negocio/${negocioId}`)
      const galeria = await page.locator('.detalle-galeria').boundingBox()
      const lateral = await page.locator('.detalle-contacto').boundingBox()
      if (vp.width >= 1000) {
        expect(lateral.x).toBeGreaterThanOrEqual(galeria.x + galeria.width)
        await expect(page.locator('.detalle-contacto')).toHaveCSS('position', 'sticky')
      } else {
        expect(lateral.y).toBeGreaterThan(galeria.y + galeria.height - 1)
        expect(Math.abs(lateral.x - galeria.x)).toBeLessThan(4)
      }
      await page.getByRole('button', { name: /Ver \/ Descargar código QR imprimible/ }).click()
      const modal = page.locator('.modal')
      await expect(modal.getByRole('img', { name: /Código QR/ })).toBeVisible()
      const cm = await modal.boundingBox()
      if (vp.width <= 600) {
        expect(Math.round(cm.width)).toBe(vp.width) // hoja inferior a todo el ancho
        expect(Math.round(cm.y + cm.height)).toBe(vp.height)
      } else {
        expect(cm.x).toBeGreaterThan(20) // diálogo centrado
        expect(cm.x + cm.width).toBeLessThan(vp.width - 20)
      }
      await page.screenshot({ path: path.join(CAPTURAS, `${vp.nombre}-qr-modal.png`) })
    })

    test('administración: tablas como tarjetas en chico y barra lateral en grande', async ({ page }) => {
      const { sa } = leerEstado()
      await sesionPorApi(page, sa.email)
      await page.goto('/admin/negocios')
      await expect(page.getByTestId('fila').first()).toBeVisible()
      const celda = page.getByTestId('fila').first().locator('td').first()
      if (vp.width < 960) {
        await expect(page.locator('.tabla thead')).toBeHidden()
        await expect(celda).toHaveCSS('display', 'flex')
        await expect(page.getByTestId('fila').first().locator('td').first()).toHaveAttribute('data-label', 'Negocio')
      } else {
        await expect(page.locator('.tabla thead')).toBeVisible()
        await expect(celda).toHaveCSS('display', 'table-cell')
      }
      await expect(page.locator('.admin-lateral')).toHaveCSS('flex-direction', vp.width >= 1000 ? 'column' : 'row')
    })

    test('formulario de negocio: los campos se apilan en móvil y se reparten en pantallas grandes', async ({ page }) => {
      const { pepe } = leerEstado()
      await sesionPorApi(page, pepe.email)
      await page.goto('/mi-negocio')
      const municipio = await page.getByLabel('Municipio *').boundingBox()
      const estado = await page.getByLabel('Estado *').boundingBox()
      if (vp.width >= 720) expect(Math.abs(municipio.y - estado.y)).toBeLessThan(4) // lado a lado
      else expect(estado.y).toBeGreaterThan(municipio.y + municipio.height - 1) // uno debajo del otro
      for (const c of [municipio, estado]) expect(c.x + c.width).toBeLessThanOrEqual(vp.width)
      const guardar = await page.getByRole('button', { name: 'Guardar cambios' }).boundingBox()
      expect(guardar.height).toBeGreaterThanOrEqual(44)
    })
  })
}
