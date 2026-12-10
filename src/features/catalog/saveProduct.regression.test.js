import { beforeEach, describe, expect, it, vi } from 'vitest'

const API = 'http://api.test'

// Real apiClient + catalog services; only the network is faked.
async function loadModules() {
  vi.resetModules()
  vi.stubEnv('VITE_API_URL', API)
  const { createProduct, updateProduct } = await import('./services')
  const { tokenStore } = await import('../../lib/tokenStore')
  return { createProduct, updateProduct, tokenStore }
}

const PRODUCT = {
  name: 'Empanada',
  description: '',
  category: 'SNACK',
  price: '1.25',
  stock: 5,
  ingredients: [2],
  imageFile: null,
}

describe('regression: saving products (d8f5549, 437d30a)', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 1 }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
  })

  // Creating a product failed because the request left without the Bearer token.
  it('creating a product sends the Bearer token to the create endpoint', async () => {
    const { createProduct, tokenStore } = await loadModules()
    tokenStore.setTokens({ access: 'tok-123', refresh: 'ref' })

    await createProduct(PRODUCT, null)

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${API}/catalog/menu/create/`)
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer tok-123')
  })

  // Multipart bodies need the browser to set the boundary: no forced JSON header.
  it('creating a product sends multipart data without a JSON Content-Type', async () => {
    const { createProduct } = await loadModules()

    await createProduct(PRODUCT, null)

    const init = fetchMock.mock.calls[0][1]
    expect(init.body).toBeInstanceOf(FormData)
    expect(init.headers).not.toHaveProperty('Content-Type')
    expect(init.body.get('name')).toBe('Empanada')
  })

  it('updating a product also carries the token and the FormData body', async () => {
    const { updateProduct, tokenStore } = await loadModules()
    tokenStore.setTokens({ access: 'tok-123', refresh: 'ref' })

    await updateProduct(7, PRODUCT, 'all')

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${API}/catalog/menu/7/?institution=all`)
    expect(init.method).toBe('PATCH')
    expect(init.headers.Authorization).toBe('Bearer tok-123')
    expect(init.body).toBeInstanceOf(FormData)
  })
})
