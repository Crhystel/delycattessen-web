import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/apiClient', () => ({ apiClient: vi.fn().mockResolvedValue({}) }))

import { apiClient } from '../../services/apiClient'
import { createStaff, deleteStaff, getStaff, updateStaff } from './services'

describe('users services', () => {
  beforeEach(() => {
    apiClient.mockClear()
  })

  it('lists the staff of an institution', async () => {
    await getStaff(null)
    await getStaff(2)

    expect(apiClient).toHaveBeenNthCalledWith(1, '/users/staff/')
    expect(apiClient).toHaveBeenNthCalledWith(2, '/users/staff/?institution=2')
  })

  it('creates staff with POST and the form as JSON', async () => {
    const data = { first_name: 'Ana', role: 'OPERATIONS_STAFF' }

    await createStaff(data, 'all')

    expect(apiClient).toHaveBeenCalledWith('/users/staff/?institution=all', {
      method: 'POST',
      body: data,
    })
  })

  it('updates staff with PATCH', async () => {
    await updateStaff(4, { is_active: false }, null)

    expect(apiClient).toHaveBeenCalledWith('/users/staff/4/', {
      method: 'PATCH',
      body: { is_active: false },
    })
  })

  it('deletes staff with DELETE', async () => {
    await deleteStaff(4, 3)

    expect(apiClient).toHaveBeenCalledWith('/users/staff/4/?institution=3', {
      method: 'DELETE',
    })
  })
})
