import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/apiClient', () => ({ apiClient: vi.fn().mockResolvedValue({}) }))

import { apiClient } from '../../services/apiClient'
import {
  downloadTeacherCreditExport,
  getTeacherCreditExport,
  getTeacherCreditReport,
  requestTeacherCreditExport,
  sendTeacherCreditStatements,
} from './services'

describe('reports services', () => {
  beforeEach(() => {
    apiClient.mockClear()
  })

  describe('getTeacherCreditReport', () => {
    it('asks for the current month when no month is given', async () => {
      await getTeacherCreditReport(null, '')

      expect(apiClient).toHaveBeenCalledWith('/pos/reports/teacher-credit/')
    })

    it('sends the month and the institution', async () => {
      await getTeacherCreditReport('all', '2026-09')

      expect(apiClient).toHaveBeenCalledWith(
        '/pos/reports/teacher-credit/?month=2026-09&institution=all',
      )
    })
  })

  describe('requestTeacherCreditExport', () => {
    it('POSTs the export request with month, file type and institution', async () => {
      await requestTeacherCreditExport(4, { month: '2026-09', fileType: 'pdf' })

      expect(apiClient).toHaveBeenCalledWith(
        '/pos/reports/teacher-credit/exports/?month=2026-09&file_type=pdf&institution=4',
        { method: 'POST' },
      )
    })

    it('omits an empty month (current month)', async () => {
      await requestTeacherCreditExport(null, { month: '', fileType: 'xlsx' })

      expect(apiClient).toHaveBeenCalledWith(
        '/pos/reports/teacher-credit/exports/?file_type=xlsx',
        { method: 'POST' },
      )
    })
  })

  describe('sendTeacherCreditStatements', () => {
    it('POSTs the resend flag in the body and the month in the query', async () => {
      await sendTeacherCreditStatements(null, { month: '2026-09', resend: true })

      expect(apiClient).toHaveBeenCalledWith(
        '/pos/reports/teacher-credit/statements/?month=2026-09',
        { method: 'POST', body: { resend: true } },
      )
    })
  })

  describe('export polling and download', () => {
    it('reads the status of an export', async () => {
      await getTeacherCreditExport(12)

      expect(apiClient).toHaveBeenCalledWith('/pos/reports/teacher-credit/exports/12/')
    })

    it('downloads the finished file as a blob', async () => {
      await downloadTeacherCreditExport(12)

      expect(apiClient).toHaveBeenCalledWith(
        '/pos/reports/teacher-credit/exports/12/download/',
        { responseType: 'blob' },
      )
    })
  })
})
