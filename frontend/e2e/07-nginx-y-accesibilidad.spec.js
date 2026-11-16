import AxeBuilder from '@axe-core/playwright'
import fs from 'node:fs'
import { auth, expect, FOTO_GRANDE, leerEstado, PASSWORD, sesionPorApi, test } from './helpers'

// ---------------------------------------------------------------- nginx (la configuración real del contenedor)
test.describe('nginx', () => {
  test('sirve la SPA con rutas profundas (el enlace del QR), caché correcta y cabeceras de seguridad', async ({ request }) => {
    const { negocioId } = leerEstado()
    const index = await request.get('/')
    expect(index.status()).toBe(200)
    expect(index.headers()['cache-control']).toBe('no-cache')
    expect(index.headers()['x-content-type-options']).toBe('nosniff')
    expect(index.headers()['x-frame-options']).toBe('SAMEORIGIN')
    const html = await index.text()

    // /negocio/{id}, /explorar, /admin/... devuelven el index.html para que la SPA enrute en el navegador
    for (const ruta of [`/negocio/${negocioId}`, '/explorar', '/admin/metricas', '/ruta/inexistente']) {
      const r = await request.get(ruta)
      expect(r.status(), ruta).toBe(200)
      expect(await r.text()).toBe(html)
    }

    // los archivos compilados llevan hash y se cachean un año
    const js = html.match(/\/assets\/[^"]+\.js/)[0]
    const asset = await request.get(js)
    expect(asset.status()).toBe(200)
    expect(asset.headers()['cache-control']).toContain('immutable')
    expect((await request.get('/assets/no-existe.js')).status()).toBe(404) // un asset inexistente NO devuelve index.html
  })

  test('/api se reenvía a la API y /media sirve las imágenes con caché', async ({ request }) => {
    const { negocioId } = leerEstado()
    const api = await request.get('/api/health')
    expect(await api.json()).toEqual({ status: 'ok' })
    const inexistente = await request.get('/api/ruta-que-no-existe')
    expect(inexistente.status()).toBe(404)
    expect(inexistente.headers()['content-type']).toContain('application/json') // no es la SPA

    const negocio = await (await request.get(`/api/posts/${negocioId}`)).json()
    const imagen = await request.get(negocio.imagenes[0].url)
    expect(imagen.status()).toBe(200)
    expect(imagen.headers()['content-type']).toBe('image/webp')
    expect(imagen.headers()['cache-control']).toContain('max-age=604800')
    expect((await request.get(negocio.qr_code_url)).headers()['content-type']).toBe('image/png')
  })

  test('acepta subidas de varios MB (el límite por defecto de nginx es 1 MB) y rechaza las de más de 70 MB', async ({ request }) => {
    const { pepe, negocioId } = leerEstado()
    const token = (await (await request.post('/api/auth/login', { data: { email: pepe.email, password: PASSWORD } })).json()).access_token
    // un JPEG válido con 4 MB de relleno al final (Pillow lo decodifica igual): el cuerpo supera 1 MB
    const pesado = Buffer.concat([fs.readFileSync(FOTO_GRANDE), Buffer.alloc(4 * 1024 * 1024)])
    const ok = await request.post(`/api/posts/${negocioId}/imagenes`, {
      headers: auth(token),
      multipart: { archivos: { name: 'pesada.jpg', mimeType: 'image/jpeg', buffer: pesado } },
    })
    expect(ok.status(), await ok.text()).toBe(201)
    const detalle = await ok.json()
    await request.delete(`/api/posts/${negocioId}/imagenes/${detalle.imagenes.at(-1).id}`, { headers: auth(token) }) // limpia

    const demasiado = await request.post(`/api/posts/${negocioId}/imagenes`, {
      headers: auth(token),
      multipart: { archivos: { name: 'enorme.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(72 * 1024 * 1024) } },
    })
    expect(demasiado.status()).toBe(413)
  })

  test('la interfaz muestra un mensaje claro cuando nginx rechaza la subida por tamaño (413)', async ({ page }) => {
    const { pepe, negocioId } = leerEstado()
    await sesionPorApi(page, pepe.email)
    await page.route(`**/api/posts/${negocioId}/imagenes`, (r) => r.fulfill({ status: 413, contentType: 'text/html', body: '<html>413 Request Entity Too Large</html>' }))
    await page.goto('/mi-negocio')
    await page.getByTestId('entrada-fotos').setInputFiles(FOTO_GRANDE)
    await expect(page.getByRole('alert').filter({ hasText: 'Los archivos son demasiado grandes' })).toBeVisible()
  })
})

// ---------------------------------------------------------------- accesibilidad (WCAG 2 A y AA) con axe-core
async function graves(page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
}

test.describe('accesibilidad', () => {
  test('vistas públicas sin violaciones graves', async ({ page }) => {
    const { negocioId } = leerEstado()
    for (const ruta of ['/', '/explorar', '/categorias', `/negocio/${negocioId}`, '/login', '/registro']) {
      await page.goto(ruta)
      await page.waitForLoadState('networkidle')
      expect(await graves(page), ruta).toEqual([])
    }
  })

  test('vistas con sesión (panel del dueño y administración) sin violaciones graves', async ({ page }) => {
    const { pepe, sa } = leerEstado()
    await sesionPorApi(page, pepe.email)
    await page.goto('/mi-negocio')
    await page.waitForLoadState('networkidle')
    expect(await graves(page), '/mi-negocio').toEqual([])

    const admin = await page.context().newPage()
    await sesionPorApi(admin, sa.email)
    for (const ruta of ['/admin/negocios', '/admin/usuarios', '/admin/etiquetas', '/admin/metricas']) {
      await admin.goto(ruta)
      await admin.waitForLoadState('networkidle')
      if (ruta.includes('metricas')) await admin.waitForTimeout(1800)
      expect(await graves(admin), ruta).toEqual([])
    }
  })

  test('componentes interactivos abiertos: filtros, menú móvil, modal del QR y diálogo de confirmación', async ({ page }) => {
    const { negocioId, pepe } = leerEstado()
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/explorar')
    await page.locator('.filtros-toggle').click()
    expect(await graves(page), 'filtros abiertos').toEqual([])
    await page.locator('.nav-toggle').click()
    expect(await graves(page), 'menú móvil').toEqual([])

    await page.goto(`/negocio/${negocioId}`)
    await page.getByRole('button', { name: /código QR imprimible/i }).click()
    expect(await graves(page), 'modal QR').toEqual([])
    await page.keyboard.press('Escape')

    await sesionPorApi(page, pepe.email)
    await page.goto('/mi-negocio')
    await page.getByRole('button', { name: 'Eliminar mi negocio' }).click()
    expect(await graves(page), 'confirmación').toEqual([])
  })

  test('se puede usar con teclado: foco visible, Escape cierra el modal y el foco vuelve al botón', async ({ page }) => {
    const { negocioId } = leerEstado()
    await page.goto(`/negocio/${negocioId}`)
    await page.keyboard.press('Tab') // primer Tab: enlace "Saltar al contenido"
    await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused()
    const boton = page.getByRole('button', { name: /código QR imprimible/i })
    await boton.focus()
    await page.keyboard.press('Enter')
    const modal = page.getByRole('dialog')
    await expect(modal).toBeVisible()
    await expect(modal.getByRole('button', { name: 'Cerrar' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(modal).toBeHidden()
    await expect(boton).toBeFocused() // el foco regresa a quien abrió el modal
  })
})
