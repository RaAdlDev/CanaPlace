import { auth, expect, leerEstado, PASSWORD, registrarPorApi, sesionPorApi, test } from './helpers'


test('super admin: los KPIs coinciden con la API y las gráficas interactivas se dibujan', async ({ page, request }) => {
  const { sa } = leerEstado()
  const token = (await (await request.post('/api/auth/login', { data: { email: sa.email, password: PASSWORD } })).json()).access_token
  await sesionPorApi(page, sa.email)
  await page.goto('/admin/metricas')

  const m = await (await request.get('/api/super-admin/metricas', { headers: auth(token) })).json()
  for (const [id, valor] of [['usuarios', m.total_usuarios], ['negocios', m.total_negocios], ['verificados', m.negocios_verificados], ['resenas', m.total_resenas]]) {
    await expect(page.getByTestId(`kpi-${id}`).locator('.kpi-valor')).toHaveText(String(valor))
  }
  await expect(page.getByTestId('activos-resumen')).toContainText(`${m.usuarios_activos_hoy} hoy`)
  expect(m.total_negocios).toBe(10) // 14 menos 4 eliminados (2 por sus dueños, 1 por un admin y 1 al eliminar a su usuario)

  const actividad = page.getByTestId('grafica-actividad')
  await expect(actividad.locator('.recharts-surface')).toBeVisible()
  await expect(page.getByTestId('grafica-tags').locator('.recharts-bar-rectangle').first()).toBeVisible()
  await actividad.locator('.recharts-surface').hover({ position: { x: 600, y: 120 } })
  await expect(actividad.locator('.recharts-tooltip-wrapper')).toContainText('Usuarios activos')

  // alternar entre día y semana vuelve a pedir los datos a la API
  const semana = page.waitForResponse((r) => r.url().includes('/super-admin/actividad?periodo=semana') && r.status() === 200)
  await page.getByRole('button', { name: 'Por semana' }).click()
  await semana
  await expect(page.getByRole('button', { name: 'Por semana' })).toHaveAttribute('aria-pressed', 'true')
  const dia = page.waitForResponse((r) => r.url().includes('/super-admin/actividad?periodo=dia') && r.status() === 200)
  await page.getByRole('button', { name: 'Por día' }).click()
  await dia
})

test('permisos: anónimo, usuario normal y administrador (que no es super admin)', async ({ page, request, browser }) => {
  const { semillas } = leerEstado()

  // anónimo: las rutas protegidas llevan a iniciar sesión
  for (const ruta of ['/mi-negocio', '/admin/negocios', '/admin/metricas']) {
    await page.goto(ruta)
    await expect(page).toHaveURL(/\/login/)
  }

  // usuario normal: sin sección de administración
  const normal = semillas[3]
  await sesionPorApi(page, normal.email)
  await page.goto('/admin/negocios')
  await expect(page.getByText('No tienes permisos para ver esta sección')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Administración' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Mi negocio' })).toBeVisible()

  // administrador (Ana): modera, pero no ve métricas ni cambia roles
  const p2 = await page.context().newPage()
  await sesionPorApi(p2, 'ana@example.com')
  await p2.goto('/admin/negocios')
  await expect(p2.getByRole('heading', { name: 'Panel de administración' })).toBeVisible()
  await expect(p2.getByRole('link', { name: 'Métricas' })).toHaveCount(0)
  await p2.goto('/admin/metricas')
  await expect(p2.getByText('Esta área es solo para el super administrador')).toBeVisible()
  await p2.goto('/admin/usuarios')
  await expect(p2.getByTestId('fila').first()).toBeVisible()
  await expect(p2.getByLabel(/^Rol de /)).toHaveCount(0) // solo el super admin cambia roles
  await expect(p2.getByRole('button', { name: 'Eliminar a Super Admin' })).toHaveCount(0)
  await p2.getByLabel('Buscar', { exact: true }).fill('ana@example.com')
  await expect(p2.getByTestId('fila')).toHaveCount(1)
  await expect(p2.getByRole('button', { name: 'Eliminar a Ana López' })).toHaveCount(0) // ni a sí misma
  await p2.getByLabel('Buscar', { exact: true }).fill('cliente1@')
  await expect(p2.getByRole('button', { name: 'Eliminar a Cliente 1' })).toBeVisible() // sí a usuarios normales
})

test('sesión: un token inválido o de un usuario eliminado vuelve al inicio de sesión con aviso', async ({ page, request }) => {
  const { sa } = leerEstado()
  await page.addInitScript(() => localStorage.setItem('canaplace_token', 'token-basura'))
  await page.goto('/mi-negocio')
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByText('Tu sesión expiró. Inicia sesión de nuevo.')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('canaplace_token'))).toBeNull()

  // usuario eliminado mientras tenía la sesión abierta
  const tokenTemporal = await registrarPorApi(request, 'Temporal', 'temporal@example.com')
  const saToken = (await (await request.post('/api/auth/login', { data: { email: sa.email, password: PASSWORD } })).json()).access_token
  const id = (await (await request.get('/api/auth/me', { headers: auth(tokenTemporal) })).json()).id
  expect((await request.delete(`/api/admin/usuarios/${id}`, { headers: auth(saToken) })).status()).toBe(204)
  const p2 = await page.context().newPage()
  await p2.addInitScript((t) => localStorage.setItem('canaplace_token', t), tokenTemporal)
  await p2.goto('/mi-negocio')
  await expect(p2).toHaveURL(/\/login/)
})

test('la sesión se conserva al recargar la página', async ({ page }) => {
  const { pepe } = leerEstado()
  await sesionPorApi(page, pepe.email)
  await page.goto('/mi-negocio')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mi negocio', exact: true })).toBeVisible()
  await expect(page.getByText('Pepe Ramírez')).toBeVisible()
})
