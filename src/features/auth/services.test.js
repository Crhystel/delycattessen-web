import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/apiClient', () => ({ apiClient: vi.fn().mockResolvedValue({}) }))

import { apiClient } from '../../services/apiClient'
import {
  changePassword,
  confirmPasswordReset,
  getMe,
  login,
  requestPasswordReset,
} from './services'

describe('auth services', () => {
  beforeEach(() => {
    apiClient.mockClear()
  })

  it('login posts the email as `username` to a public endpoint', async () => {
    await login('admin@x.com', 'secreto')

    expect(apiClient).toHaveBeenCalledWith('/token/', {
      method: 'POST',
      body: { username: 'admin@x.com', password: 'secreto' },
      auth: false,
    })
  })

  it('getMe reads the signed-in profile (authenticated)', async () => {
    await getMe()

    expect(apiClient).toHaveBeenCalledWith('/users/me/')
  })

  it('changePassword maps camelCase fields to the API names and stays authenticated', async () => {
    await changePassword({ currentPassword: 'a', newPassword: 'b', confirmPassword: 'b' })

    const [url, options] = apiClient.mock.calls[0]
    expect(url).toBe('/users/change-password/')
    expect(options.body).toEqual({
      current_password: 'a',
      new_password: 'b',
      confirm_password: 'b',
    })
    expect(options).not.toHaveProperty('auth')
  })

  it('password reset request is public', async () => {
    await requestPasswordReset('a@x.com')

    expect(apiClient).toHaveBeenCalledWith('/users/password-reset/request/', {
      method: 'POST',
      body: { email: 'a@x.com' },
      auth: false,
    })
  })

  it('password reset confirmation is public and sends the code', async () => {
    await confirmPasswordReset('a@x.com', '123456', 'nueva', 'nueva')

    expect(apiClient).toHaveBeenCalledWith('/users/password-reset/confirm/', {
      method: 'POST',
      body: {
        email: 'a@x.com',
        code: '123456',
        new_password: 'nueva',
        confirm_password: 'nueva',
      },
      auth: false,
    })
  })
})
