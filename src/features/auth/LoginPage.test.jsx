import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ current: {} }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth.current }))
vi.mock('./components/ForgotPasswordModal', () => ({
  default: ({ open }) => (open ? <p>Modal de recuperación</p> : null),
}))

import LoginPage from './LoginPage'

function setAuth(overrides = {}) {
  auth.current = {
    login: vi.fn().mockResolvedValue({}),
    clearSessionExpired: vi.fn(),
    sessionExpired: false,
    sessionEndReason: 'expired',
    isAuthenticated: false,
    role: null,
    ...overrides,
  }
  return auth.current
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/admin/dashboard" element={<p>Panel de administración</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function fillAndSubmit(email = 'admin@x.com', password = 'secreto123') {
  await userEvent.type(screen.getByLabelText('Correo'), email)
  await userEvent.type(screen.getByLabelText('Contraseña'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
}

describe('LoginPage', () => {
  beforeEach(() => setAuth())

  it('submits the credentials and goes to the dashboard', async () => {
    const { login } = auth.current
    renderLogin()

    await fillAndSubmit()

    expect(login).toHaveBeenCalledWith('admin@x.com', 'secreto123')
    expect(await screen.findByText('Panel de administración')).toBeInTheDocument()
  })

  it('shows the error returned by the login (e.g. a non-admin account) and stays on the page (a550892)', async () => {
    setAuth({
      login: vi.fn().mockRejectedValue(new Error('Esta cuenta no tiene acceso al panel de administración.')),
    })
    renderLogin()

    await fillAndSubmit()

    expect(
      await screen.findByText('Esta cuenta no tiene acceso al panel de administración.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Panel de administración')).not.toBeInTheDocument()
  })

  it('falls back to a generic message when the error has no text', async () => {
    setAuth({ login: vi.fn().mockRejectedValue(new Error('')) })
    renderLogin()

    await fillAndSubmit()

    expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeInTheDocument()
  })

  it('disables the button while the request is in flight', async () => {
    let finish
    setAuth({ login: vi.fn(() => new Promise((resolve) => (finish = resolve))) })
    renderLogin()

    await fillAndSubmit()

    expect(screen.getByRole('button', { name: 'Ingresando...' })).toBeDisabled()
    finish({})
    expect(await screen.findByText('Panel de administración')).toBeInTheDocument()
  })

  it('clears the previous session notice when submitting', async () => {
    const { clearSessionExpired } = setAuth({ sessionExpired: true })
    renderLogin()

    await fillAndSubmit()

    expect(clearSessionExpired).toHaveBeenCalled()
  })

  it('tells the user that the session expired', () => {
    setAuth({ sessionExpired: true, sessionEndReason: 'expired' })

    renderLogin()

    expect(screen.getByText(/Tu sesión expiró\./)).toBeInTheDocument()
  })

  it('tells the user that the session was closed for inactivity', () => {
    setAuth({ sessionExpired: true, sessionEndReason: 'inactivity' })

    renderLogin()

    expect(screen.getByText(/Tu sesión se cerró por inactividad\./)).toBeInTheDocument()
  })

  it('redirects a stored admin session straight to the dashboard', () => {
    setAuth({ isAuthenticated: true, role: 'ADMIN' })

    renderLogin()

    expect(screen.getByText('Panel de administración')).toBeInTheDocument()
  })

  it('does not redirect an authenticated non-admin', () => {
    setAuth({ isAuthenticated: true, role: 'TEACHER' })

    renderLogin()

    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('opens the password recovery modal', async () => {
    renderLogin()

    await userEvent.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }))

    expect(screen.getByText('Modal de recuperación')).toBeInTheDocument()
  })
})
