import { expect, it, vi } from 'vitest'

vi.mock('../../services/apiClient', () => ({ apiClient: vi.fn().mockResolvedValue([]) }))

import { apiClient } from '../../services/apiClient'
import { getInstitutions } from './services'

it('getInstitutions lists the campuses the user can see', async () => {
  await getInstitutions()

  expect(apiClient).toHaveBeenCalledWith('/users/institutions/')
})
