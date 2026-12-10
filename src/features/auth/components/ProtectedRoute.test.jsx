import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => ({ current: {} }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => authState.current }))

import { BasePermission, IsAdmin } from '../../../lib/permissions'
import ProtectedRoute from './ProtectedRoute'

function renderRoute(routeProps = {}) {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/" element={<p>Pantalla de login</p>} />
        <Route path="/cambiar-contrasena" element={<p>Cambio de contraseña</p>} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute {...routeProps}>
              <p>Panel</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

function setAuth(overrides) {
  authState.current = {
    isAuthenticated: true,
    role: 'ADMIN',
    isLoadingUser: false,
    mustChangePassword: false,
    ...overrides,
  }
}

describe('ProtectedRoute', () => {
  beforeEach(() => setAuth())

  it('renders the children for an authenticated user', () => {
    renderRoute()

    expect(screen.getByText('Panel')).toBeInTheDocument()
  })

  it('redirects an anonymous visitor to the login', () => {
    setAuth({ isAuthenticated: false, role: null })

    renderRoute()

    expect(screen.getByText('Pantalla de login')).toBeInTheDocument()
    expect(screen.queryByText('Panel')).not.toBeInTheDocument()
  })

  it('shows a loading state while the stored session is validated', () => {
    setAuth({ isLoadingUser: true, isAuthenticated: false })

    renderRoute()

    expect(screen.getByText('Cargando sesión...')).toBeInTheDocument()
    expect(screen.queryByText('Pantalla de login')).not.toBeInTheDocument()
  })

  it('redirects a non-admin when the route requires IsAdmin', () => {
    setAuth({ role: 'TEACHER' })

    renderRoute({ permission: new IsAdmin() })

    expect(screen.getByText('Pantalla de login')).toBeInTheDocument()
  })

  it('lets an admin through an IsAdmin route', () => {
    renderRoute({ permission: new IsAdmin() })

    expect(screen.getByText('Panel')).toBeInTheDocument()
  })

  it('sends an account with a temporary password to change it first', () => {
    setAuth({ mustChangePassword: true })

    renderRoute({ permission: new IsAdmin() })

    expect(screen.getByText('Cambio de contraseña')).toBeInTheDocument()
    expect(screen.queryByText('Panel')).not.toBeInTheDocument()
  })

  it('allows the pending-password-change screen itself', () => {
    setAuth({ mustChangePassword: true })

    renderRoute({ allowPendingPasswordChange: true })

    expect(screen.getByText('Panel')).toBeInTheDocument()
  })

  it('still redirects to the login (not to the password change) when anonymous with the flag', () => {
    setAuth({ isAuthenticated: false, mustChangePassword: true })

    renderRoute()

    expect(screen.getByText('Pantalla de login')).toBeInTheDocument()
  })

  it('honours any custom permission class', () => {
    class DenyAll extends BasePermission {
      hasPermission() {
        return false
      }
    }

    renderRoute({ permission: new DenyAll() })

    expect(screen.getByText('Pantalla de login')).toBeInTheDocument()
  })
})
