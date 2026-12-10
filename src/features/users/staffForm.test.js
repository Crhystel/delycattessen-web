import { describe, expect, it } from 'vitest'
import { EMPTY_STAFF_FORM, fullName, staffToForm } from './staffForm'

describe('staffForm', () => {
  it('starts with all the API name fields and the email empty', () => {
    expect(EMPTY_STAFF_FORM).toEqual({
      first_name: '',
      second_name: '',
      last_name: '',
      second_last_name: '',
      email: '',
    })
  })

  it('staffToForm keeps only the editable fields', () => {
    const member = {
      id: 5,
      role: 'OPERATIONS_STAFF',
      first_name: 'Ana',
      second_name: 'María',
      last_name: 'Pérez',
      second_last_name: 'Loor',
      email: 'ana@x.com',
    }

    expect(staffToForm(member)).toEqual({
      first_name: 'Ana',
      second_name: 'María',
      last_name: 'Pérez',
      second_last_name: 'Loor',
      email: 'ana@x.com',
    })
  })

  it('fullName joins the four name parts in order', () => {
    expect(
      fullName({ first_name: 'Ana', second_name: 'María', last_name: 'Pérez', second_last_name: 'Loor' }),
    ).toBe('Ana María Pérez Loor')
  })

  it('fullName skips empty or missing parts without extra spaces', () => {
    expect(fullName({ first_name: 'Ana', second_name: '', last_name: 'Pérez' })).toBe('Ana Pérez')
    expect(fullName({})).toBe('')
  })
})
