import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Field, Input, Select, Textarea } from './Field'

describe('Field', () => {
  it('renders a <label> by default and links it to its input', () => {
    render(
      <Field label="Correo">
        <Input type="email" />
      </Field>,
    )

    expect(screen.getByLabelText('Correo').tagName).toBe('INPUT')
  })

  it('shows the hint below the control', () => {
    render(
      <Field label="Correo" hint="Usa tu correo institucional">
        <Input type="email" />
      </Field>,
    )

    expect(screen.getByText('Usa tu correo institucional')).toBeInTheDocument()
  })

  it('renders a <div> with as="div" (f5104de)', () => {
    const { container } = render(
      <Field as="div" label="Ingredientes">
        <button type="button">chip</button>
      </Field>,
    )

    expect(container.querySelector('label')).toBeNull()
    expect(container.firstChild.tagName).toBe('DIV')
  })

  // f5104de: a <label> forwards any click inside it to its first button, so
  // clicking a chip field used to fire the first chip's "remove" button.
  it('a click on the label text never fires a button inside an as="div" field (f5104de)', async () => {
    const onRemove = vi.fn()
    render(
      <Field as="div" label="Ingredientes">
        <button type="button" onClick={onRemove}>
          quitar
        </button>
      </Field>,
    )

    await userEvent.click(screen.getByText('Ingredientes'))

    expect(onRemove).not.toHaveBeenCalled()
  })

  it('shows why as="div" is needed: a plain label does forward the click to its first button', async () => {
    const onRemove = vi.fn()
    render(
      <Field label="Ingredientes">
        <button type="button" onClick={onRemove}>
          quitar
        </button>
      </Field>,
    )

    await userEvent.click(screen.getByText('Ingredientes'))

    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it('Input, Select and Textarea pass their props through', () => {
    render(
      <>
        <Input placeholder="nombre" />
        <Select aria-label="categoria" defaultValue="b">
          <option value="a">A</option>
          <option value="b">B</option>
        </Select>
        <Textarea placeholder="detalle" />
      </>,
    )

    expect(screen.getByPlaceholderText('nombre')).toBeInTheDocument()
    expect(screen.getByLabelText('categoria')).toHaveValue('b')
    expect(screen.getByPlaceholderText('detalle').tagName).toBe('TEXTAREA')
  })
})
