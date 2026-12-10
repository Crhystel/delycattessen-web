import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProductsTable from './ProductsTable'

const PRODUCTS = [
  { id: 1, name: 'Empanada', description: 'De queso', category: 'SNACK', price: '1.5', stock: 10, image: null, institution_name: 'Sede A' },
  { id: 2, name: 'Jugo', description: '', category: 'BEBIDA', price: '1.00', stock: 0, image: null, institution_name: 'Sede B' },
]

function setup(overrides = {}) {
  const props = {
    products: PRODUCTS,
    loading: false,
    showInstitution: false,
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onPreview: vi.fn(),
    ...overrides,
  }
  render(<ProductsTable {...props} />)
  return props
}

// The table and the phone cards are both in the DOM (CSS hides one), so scope to the table.
function table() {
  return within(screen.getAllByRole('table')[0])
}

describe('ProductsTable', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists the products with price, stock and category', () => {
    setup()

    const row = table().getByText('Empanada').closest('tr')
    expect(within(row).getByText('$1.50')).toBeInTheDocument()
    expect(within(row).getByText('10 u.')).toBeInTheDocument()
    expect(within(row).getByText('SNACK')).toBeInTheDocument()
  })

  it('shows the loading text while loading', () => {
    setup({ loading: true })

    expect(table().getByText('Cargando productos...')).toBeInTheDocument()
    expect(table().queryByText('Empanada')).not.toBeInTheDocument()
  })

  it('shows an empty state when there are no products', () => {
    setup({ products: [] })

    expect(table().getByText('No se encontraron productos.')).toBeInTheDocument()
  })

  it('shows the institution column only for the consolidated view', () => {
    setup({ showInstitution: true })

    expect(table().getByText('Sede')).toBeInTheDocument()
    expect(table().getByText('Sede A')).toBeInTheDocument()
  })

  it('hides the institution column otherwise', () => {
    setup()

    expect(table().queryByText('Sede')).not.toBeInTheDocument()
  })

  it('dims products without stock', () => {
    setup()

    expect(table().getByText('Jugo').closest('tr')).toHaveClass('opacity-50')
    expect(table().getByText('Empanada').closest('tr')).not.toHaveClass('opacity-50')
  })

  it('edits the clicked product', async () => {
    const { onEdit } = setup()
    const row = table().getByText('Empanada').closest('tr')

    await userEvent.click(within(row).getByRole('button', { name: 'Editar producto' }))

    expect(onEdit).toHaveBeenCalledWith(PRODUCTS[0])
  })

  // a550892: deleting a product now asks for confirmation first.
  describe('delete confirmation (a550892)', () => {
    it('deletes only after the user confirms', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
      const { onDelete } = setup()
      const row = table().getByText('Empanada').closest('tr')

      await userEvent.click(within(row).getByRole('button', { name: 'Eliminar producto' }))

      expect(confirm).toHaveBeenCalledWith(expect.stringContaining('"Empanada"'))
      expect(onDelete).toHaveBeenCalledWith(1)
    })

    it('does nothing when the user cancels', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false)
      const { onDelete } = setup()
      const row = table().getByText('Empanada').closest('tr')

      await userEvent.click(within(row).getByRole('button', { name: 'Eliminar producto' }))

      expect(onDelete).not.toHaveBeenCalled()
    })
  })
})
