import { describe, expect, it } from 'vitest'
import { isImageSource } from './images'

describe('isImageSource', () => {
  it.each([
    'data:image/png;base64,AAAA',
    'https://cdn.example.com/a.png',
    'http://127.0.0.1:8000/media/a.png',
    'blob:http://localhost/1234',
    '/media/products/a.png',
  ])('accepts %s', (value) => {
    expect(isImageSource(value)).toBe(true)
  })

  it.each(['🥪', '', 'plain-text', null, undefined, 42, {}])(
    'rejects %s',
    (value) => {
      expect(isImageSource(value)).toBe(false)
    },
  )
})
