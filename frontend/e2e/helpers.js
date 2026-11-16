import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test as base } from '@playwright/test'

const aqui = path.dirname(fileURLToPath(import.meta.url))
export const FOTO_GRANDE = path.join(aqui, 'fixtures', 'foto-grande.jpg')
export const FOTO_PNG = path.join(aqui, 'fixtures', 'foto-pequena.png')
export const NO_ES_IMAGEN = path.join(aqui, 'fixtures', 'no-es-imagen.jpg')
export const PASSWORD = 'clave-segura-1'
const ESTADO = path.join(aqui, '.estado.json')

export const guardarEstado = (datos) => fs.writeFileSync(ESTADO, JSON.stringify({ ...leerEstado(), ...datos }, null, 2))
export const leerEstado = () => (fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : {})

/** Igual que `test`, pero falla si el navegador reporta excepciones, console.error o respuestas 5xx. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const problemas = []
    page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}\n${(e.stack || '').split('\n').slice(0, 6).join('\n')}`))
    page.on('console', (m) => {
      // los 4xx esperados (login incorrecto, 409, 422…) también se registran como "Failed to load resource"
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problemas.push(`console.error: ${m.text()}`)
    })
    page.on('response', (r) => {
      if (r.status() >= 500) problemas.push(`HTTP ${r.status()} ${r.url()}`)
    })
    await use(page)
    expect(problemas, 'errores del navegador o respuestas 5xx').toEqual([])
  },
})
export { expect }

// ---------------------------------------------------------------- acciones por la interfaz
export async function registrarPorUI(page, { nombre, email, password = PASSWORD }) {
  await page.goto('/registro')
  await page.getByLabel('Nombre').fill(nombre)
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
}

export async function loginPorUI(page, email, password = PASSWORD, destino = '/login') {
  await page.goto(destino)
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

export async function cerrarSesion(page) {
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByRole('link', { name: 'Ingresar' })).toBeVisible()
}

/** Inicia sesión por API y deja el token en localStorage antes de cargar cualquier página (rápido). */
export async function sesionPorApi(page, email, password = PASSWORD) {
  const r = await page.request.post('/api/auth/login', { data: { email, password } })
  expect(r.ok(), `login de ${email}`).toBeTruthy()
  const { access_token } = await r.json()
  await page.addInitScript((t) => localStorage.setItem('canaplace_token', t), access_token)
  return access_token
}

// ---------------------------------------------------------------- datos por API (para sembrar)
export async function registrarPorApi(request, nombre, email) {
  const r = await request.post('/api/auth/registro', { data: { nombre, email, password: PASSWORD } })
  expect(r.status(), `registro de ${email}`).toBe(201)
  return (await r.json()).access_token
}

export async function crearNegocioPorApi(request, token, datos) {
  const r = await request.post('/api/posts/', { data: datos, headers: { Authorization: `Bearer ${token}` } })
  expect(r.status(), `crear negocio ${datos.nombre_negocio}: ${await r.text()}`).toBe(201)
  return r.json()
}

/** Contexto de navegador nuevo (sin sesión) con la misma configuración que las pruebas. */
export const nuevoContexto = (browser) =>
  browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:8080', viewport: { width: 1280, height: 800 }, locale: 'es-MX' })

export const auth = (token) => ({ Authorization: `Bearer ${token}` })
