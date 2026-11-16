import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

let consolaError
beforeEach(() => {
  consolaError = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  // Cualquier console.error (advertencias de React, act(), props inválidas…) hace fallar la prueba.
  const llamadas = consolaError.mock.calls.map((c) => c.map(String).join(' '))
  consolaError.mockRestore()
  if (llamadas.length) throw new Error(`console.error durante la prueba:\n${llamadas.join('\n')}`)
})
