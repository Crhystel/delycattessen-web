import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import IngredientAllergenFields from './IngredientAllergenFields'

function setup(overrides = {}) {
  const props = {
    value: ['Tomate', 'Queso'],
    onChange: vi.fn(),
    error: '',
    catalog: {
      ingredients: [{ id: 1, name: 'Tomate' }, { id: 2, name: 'Queso' }, { id: 3, name: 'Pollo' }],
      allergens: [],
      addIngredient: vi.fn(),
      toggleAllergen: vi.fn(),
      markNoAllergens: vi.fn(),
    },
    selected: [],
    ...overrides,
  }
  render(<IngredientAllergenFields {...props} />)
  return props
}

describe('IngredientAllergenFields', () => {
  // f5104de: clicking the field's label/hint (or its padding) removed the first ingredient.
  it('clicking the label does not delete the first ingredient (f5104de)', async () => {
    const { onChange } = setup()

    await userEvent.click(screen.getByText('Ingredientes (obligatorio)'))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('clicking the hint text does not delete the first ingredient (f5104de)', async () => {
    const { onChange } = setup()

    await userEvent.click(screen.getByText(/Busca en el catálogo o agrega uno nuevo/))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('clicking inside the text input does not delete anything (f5104de)', async () => {
    const { onChange } = setup()

    await userEvent.click(screen.getByPlaceholderText('Agregar otro...'))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('the remove button of a chip still removes exactly that ingredient', async () => {
    const { onChange } = setup()
    const chip = screen.getByText('Queso').closest('span')

    await userEvent.click(chip.querySelector('button'))

    expect(onChange).toHaveBeenCalledWith(['Tomate'])
  })

  it('shows the validation error', () => {
    setup({ error: 'Agrega al menos un ingrediente.' })

    expect(screen.getByText('Agrega al menos un ingrediente.')).toBeInTheDocument()
  })

  it('suggests catalog matches and adds the picked one', async () => {
    const { onChange } = setup({ value: [] })

    await userEvent.type(screen.getByPlaceholderText('Buscar ingrediente del catálogo...'), 'pol')
    await userEvent.click(screen.getByRole('button', { name: 'Pollo' }))

    expect(onChange).toHaveBeenCalledWith(['Pollo'])
  })

  it('offers to create an ingredient that is not in the catalog and registers it', async () => {
    const { onChange, catalog } = setup({ value: [] })

    await userEvent.type(screen.getByPlaceholderText('Buscar ingrediente del catálogo...'), 'Albahaca')
    await userEvent.click(screen.getByRole('button', { name: /como nuevo ingrediente/ }))

    expect(onChange).toHaveBeenCalledWith(['Albahaca'])
    expect(catalog.addIngredient).toHaveBeenCalledWith('Albahaca')
  })

  it('does not suggest an ingredient that is already selected', async () => {
    setup({ value: ['Pollo'] })

    await userEvent.type(screen.getByPlaceholderText('Agregar otro...'), 'pol')

    expect(screen.queryByRole('button', { name: 'Pollo' })).not.toBeInTheDocument()
  })
})
