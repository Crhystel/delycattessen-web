import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
const institution = vi.hoisted(() => ({ current: {} }))
const api = vi.hoisted(() => ({
  getTeacherCreditReport: vi.fn(),
  requestTeacherCreditExport: vi.fn(),
  getTeacherCreditExport: vi.fn(),
  downloadTeacherCreditExport: vi.fn(),
  sendTeacherCreditStatements: vi.fn(),
}))

vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../context/InstitutionContext', () => ({
  useInstitution: () => institution.current,
}))
vi.mock('./services', () => api)
// The top bar needs auth and router context that are not what this page test is about.
vi.mock('../../layouts/Topbar', () => ({ default: ({ title }) => <h1>{title}</h1> }))

import TeacherConsumptionReportPage from './TeacherConsumptionReportPage'

const REPORT = {
  date_from: '2026-10-01',
  date_to: '2026-10-14',
  teachers: [
    {
      teacher_id: 1,
      full_name: 'Ana Pérez',
      email: 'ana@x.com',
      institution_name: 'Sede Central',
      consumptions: 2,
      total: '8.50',
      statement_status: null,
      statement_sent_at: null,
      sales: [],
    },
  ],
  totals: { teachers: 1, consumptions: 2, amount: '8.50' },
}

describe('TeacherConsumptionReportPage', () => {
  beforeEach(() => {
    institution.current = { selectedInstitution: null, selectedInstitutionName: 'Sede Central' }
    api.getTeacherCreditReport.mockResolvedValue(REPORT)
  })

  // 11e92cc: the page read `selectedInstitution.name`, which crashes when the
  // selection is null (the user's own institution) or "all".
  describe('institution selection (11e92cc)', () => {
    it.each([
      [null, 'Sede Central'],
      ['all', 'Todas las instituciones'],
      [7, 'Sede Norte'],
    ])('renders without crashing when the selection is %s', async (selected, name) => {
      institution.current = { selectedInstitution: selected, selectedInstitutionName: name }

      render(<TeacherConsumptionReportPage />)

      expect(await screen.findByText('Ana Pérez')).toBeInTheDocument()
      expect(screen.getByText(name, { selector: 'p' })).toBeInTheDocument()
      expect(api.getTeacherCreditReport).toHaveBeenCalledWith(selected, '')
    })
  })

  it('shows the totals of the report', async () => {
    render(<TeacherConsumptionReportPage />)

    expect(await screen.findByText('$8.50', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('Docentes con consumo')).toBeInTheDocument()
    expect(screen.getAllByText('1 al 14 de octubre de 2026').length).toBeGreaterThan(0)
  })

  it('shows the teacher in the table and a dash for stats while loading', () => {
    api.getTeacherCreditReport.mockReturnValue(new Promise(() => {}))

    render(<TeacherConsumptionReportPage />)

    expect(screen.getByText('Cargando reporte...')).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3)
  })

  it('shows the error with a retry button when the report fails', async () => {
    api.getTeacherCreditReport.mockRejectedValueOnce(new Error('Servidor caído'))

    render(<TeacherConsumptionReportPage />)

    expect(await screen.findByText(/No se pudo cargar el reporte: Servidor caído/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(api.getTeacherCreditReport).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument()
  })

  it('shows an empty state and disables the exports when nobody consumed on credit', async () => {
    api.getTeacherCreditReport.mockResolvedValue({
      ...REPORT,
      teachers: [],
      totals: { teachers: 0, consumptions: 0, amount: '0.00' },
    })

    render(<TeacherConsumptionReportPage />)

    expect(await screen.findByText('No hay consumos a crédito en este mes.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Exportar Excel/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Exportar PDF/ })).toBeDisabled()
  })

  it('does not allow sending statements for the month in progress', async () => {
    render(<TeacherConsumptionReportPage />)
    await screen.findByText('Ana Pérez')

    expect(screen.getByRole('button', { name: /Enviar estado de cuenta/ })).toBeDisabled()
    expect(screen.getByText(/se envía cuando el mes cierra/)).toBeInTheDocument()
  })

  it('asks the server for a past month when another one is chosen', async () => {
    const { container } = render(<TeacherConsumptionReportPage />)
    await screen.findByText('Ana Pérez')
    const monthInput = container.querySelector('input[type="month"]')

    fireEvent.change(monthInput, { target: { value: '2026-03' } })

    await waitFor(() => expect(api.getTeacherCreditReport).toHaveBeenCalledWith(null, '2026-03'))
  })
})
