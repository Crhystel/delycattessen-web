import { beforeEach, describe, expect, it, vi } from 'vitest'

const API = 'http://api.test'

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// The client reads VITE_API_URL when the module is evaluated, so every test
// loads a fresh module graph (apiClient, tokenStore and eventBus together).
async function loadClient() {
  vi.resetModules()
  vi.stubEnv('VITE_API_URL', API)
  const { apiClient } = await import('./apiClient')
  const { tokenStore } = await import('../lib/tokenStore')
  const { authEvents, SESSION_EXPIRED } = await import('../lib/eventBus')
  return { apiClient, tokenStore, authEvents, SESSION_EXPIRED }
}

describe('apiClient', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  describe('request building', () => {
    it('prefixes the endpoint with the API base URL and defaults to GET', async () => {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(json(200, { ok: true }))

      const data = await apiClient('/users/me/')

      expect(data).toEqual({ ok: true })
      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toBe(`${API}/users/me/`)
      expect(init.method).toBe('GET')
      expect(init.body).toBeUndefined()
    })

    it('sends the stored access token as a Bearer header', async () => {
      const { apiClient, tokenStore } = await loadClient()
      tokenStore.setTokens({ access: 'abc', refresh: 'ref' })
      fetchMock.mockResolvedValue(json(200, {}))

      await apiClient('/users/me/')

      expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer abc')
    })

    it('does not send Authorization when there is no token', async () => {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(json(200, {}))

      await apiClient('/users/me/')

      expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Authorization')
    })

    it('omits the token on public endpoints (auth: false) even when one is stored', async () => {
      const { apiClient, tokenStore } = await loadClient()
      tokenStore.setTokens({ access: 'abc', refresh: 'ref' })
      fetchMock.mockResolvedValue(json(200, {}))

      await apiClient('/token/', { method: 'POST', body: {}, auth: false })

      expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Authorization')
    })

    it('serializes JSON bodies with a JSON Content-Type', async () => {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(json(200, {}))

      await apiClient('/x/', { method: 'POST', body: { a: 1 } })

      const init = fetchMock.mock.calls[0][1]
      expect(init.headers['Content-Type']).toBe('application/json')
      expect(init.body).toBe('{"a":1}')
    })

    it('sends FormData untouched and without a forced Content-Type', async () => {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(json(200, {}))
      const form = new FormData()
      form.append('name', 'Empanada')

      await apiClient('/catalog/menu/create/', {
        method: 'POST',
        body: form,
        isFormData: true,
      })

      const init = fetchMock.mock.calls[0][1]
      expect(init.body).toBe(form)
      expect(init.headers).not.toHaveProperty('Content-Type')
    })
  })

  describe('response parsing', () => {
    it('returns null for an empty success body (e.g. 204)', async () => {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

      await expect(apiClient('/x/', { method: 'DELETE' })).resolves.toBeNull()
    })

    it('returns a Blob when responseType is "blob"', async () => {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(new Response('file-bytes', { status: 200 }))

      const blob = await apiClient('/export/download/', { responseType: 'blob' })

      expect(blob.size).toBe('file-bytes'.length)
      expect(typeof blob.arrayBuffer).toBe('function')
    })

    it('still reads error bodies as JSON when responseType is "blob"', async () => {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(json(404, { detail: 'No existe el archivo.' }))

      await expect(
        apiClient('/export/download/', { responseType: 'blob' }),
      ).rejects.toThrow('No existe el archivo.')
    })
  })

  // Regressions 1329035 (DRF field errors) and a550892 (nested DRF errors): the
  // user must see the server's text, not the generic message.
  describe('error messages', () => {
    async function failWith(status, body) {
      const { apiClient } = await loadClient()
      fetchMock.mockResolvedValue(
        body === undefined ? new Response('<html>', { status }) : json(status, body),
      )
      return apiClient('/x/', { auth: false })
    }

    it('uses `detail` first', async () => {
      await expect(failWith(400, { detail: 'Detalle', message: 'Otro' })).rejects.toThrow('Detalle')
    })

    it('uses `message` when there is no detail', async () => {
      await expect(failWith(400, { message: 'Mensaje' })).rejects.toThrow('Mensaje')
    })

    it('surfaces the first message of a DRF field error', async () => {
      await expect(
        failWith(400, { email: ['Correo inválido.', 'Otro'] }),
      ).rejects.toThrow('Correo inválido.')
    })

    it('surfaces non_field_errors', async () => {
      await expect(
        failWith(400, { non_field_errors: ['Las contraseñas no coinciden.'] }),
      ).rejects.toThrow('Las contraseñas no coinciden.')
    })

    it('digs into nested DRF errors (list of objects with lists)', async () => {
      await expect(
        failWith(400, { items: [{}, { product_id: ['Stock insuficiente.'] }] }),
      ).rejects.toThrow('Stock insuficiente.')
    })

    it('falls back to a generic Spanish message for a non-JSON body', async () => {
      await expect(failWith(500, undefined)).rejects.toThrow(
        'Ocurrió un error al conectar con el servidor.',
      )
    })

    it('falls back to the generic message when the body has no text', async () => {
      await expect(failWith(400, { count: 3, ok: false })).rejects.toThrow(
        'Ocurrió un error al conectar con el servidor.',
      )
    })
  })

  describe('automatic token renewal on 401', () => {
    function seed(tokenStore) {
      tokenStore.setTokens({ access: 'old', refresh: 'ref-1' })
    }

    // Protected endpoints accept only the renewed token; the refresh answer is configurable.
    function route(refreshHandler) {
      return async (url, init) => {
        if (url === `${API}/token/refresh/`) return refreshHandler(init)
        const auth = init.headers.Authorization
        return auth === 'Bearer new' ? json(200, { ok: true }) : json(401, { detail: 'expired' })
      }
    }

    it('renews the token and replays the request once', async () => {
      const { apiClient, tokenStore } = await loadClient()
      seed(tokenStore)
      fetchMock.mockImplementation(route(() => json(200, { access: 'new' })))

      const data = await apiClient('/users/me/')

      expect(data).toEqual({ ok: true })
      expect(fetchMock).toHaveBeenCalledTimes(3)
      const refreshCall = fetchMock.mock.calls[1]
      expect(refreshCall[0]).toBe(`${API}/token/refresh/`)
      expect(JSON.parse(refreshCall[1].body)).toEqual({ refresh: 'ref-1' })
      expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer new')
    })

    it('stores the renewed pair and keeps the old refresh token when none is rotated', async () => {
      const { apiClient, tokenStore } = await loadClient()
      seed(tokenStore)
      fetchMock.mockImplementation(route(() => json(200, { access: 'new' })))

      await apiClient('/users/me/')

      expect(tokenStore.getAccess()).toBe('new')
      expect(tokenStore.getRefresh()).toBe('ref-1')
    })

    it('stores a rotated refresh token when the server sends one', async () => {
      const { apiClient, tokenStore } = await loadClient()
      seed(tokenStore)
      fetchMock.mockImplementation(
        route(() => json(200, { access: 'new', refresh: 'ref-2' })),
      )

      await apiClient('/users/me/')

      expect(tokenStore.getRefresh()).toBe('ref-2')
    })

    it('shares ONE refresh call between concurrent 401s', async () => {
      const { apiClient, tokenStore } = await loadClient()
      seed(tokenStore)
      fetchMock.mockImplementation(route(() => json(200, { access: 'new' })))

      const results = await Promise.all([
        apiClient('/a/'),
        apiClient('/b/'),
        apiClient('/c/'),
      ])

      expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }])
      const refreshCalls = fetchMock.mock.calls.filter(
        ([url]) => url === `${API}/token/refresh/`,
      )
      expect(refreshCalls).toHaveLength(1)
    })

    it('replays only ONCE: a second 401 expires the session without another refresh', async () => {
      const { apiClient, tokenStore, authEvents, SESSION_EXPIRED } = await loadClient()
      seed(tokenStore)
      const expired = vi.fn()
      authEvents.on(SESSION_EXPIRED, expired)
      fetchMock.mockImplementation(async (url) =>
        url === `${API}/token/refresh/`
          ? json(200, { access: 'new' })
          : json(401, { detail: 'still no' }),
      )

      await expect(apiClient('/users/me/')).rejects.toThrow('still no')

      expect(fetchMock).toHaveBeenCalledTimes(3)
      expect(expired).toHaveBeenCalledTimes(1)
    })

    it('emits SESSION_EXPIRED when the refresh token is rejected, without clearing storage', async () => {
      const { apiClient, tokenStore, authEvents, SESSION_EXPIRED } = await loadClient()
      seed(tokenStore)
      tokenStore.setProfile({ role: 'ADMIN' })
      const expired = vi.fn()
      authEvents.on(SESSION_EXPIRED, expired)
      fetchMock.mockImplementation(route(() => json(401, { detail: 'bad refresh' })))

      await expect(apiClient('/users/me/')).rejects.toThrow('expired')

      expect(expired).toHaveBeenCalledTimes(1)
      expect(tokenStore.getAccess()).toBe('old')
      expect(tokenStore.getRefresh()).toBe('ref-1')
      expect(tokenStore.getProfile()).toEqual({ role: 'ADMIN' })
    })

    it('emits SESSION_EXPIRED without calling the server when there is no refresh token', async () => {
      const { apiClient, tokenStore, authEvents, SESSION_EXPIRED } = await loadClient()
      tokenStore.setTokens({ access: 'old', refresh: null })
      const expired = vi.fn()
      authEvents.on(SESSION_EXPIRED, expired)
      fetchMock.mockResolvedValue(json(401, { detail: 'expired' }))

      await expect(apiClient('/users/me/')).rejects.toThrow('expired')

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(expired).toHaveBeenCalledTimes(1)
    })

    it('does not try to renew a 401 on a request that carried no token', async () => {
      const { apiClient, authEvents, SESSION_EXPIRED } = await loadClient()
      const expired = vi.fn()
      authEvents.on(SESSION_EXPIRED, expired)
      fetchMock.mockResolvedValue(json(401, { detail: 'Credenciales incorrectas.' }))

      await expect(
        apiClient('/token/', { method: 'POST', body: {}, auth: false }),
      ).rejects.toThrow('Credenciales incorrectas.')

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(expired).not.toHaveBeenCalled()
    })

    it('treats a refresh 5xx as transient: no SESSION_EXPIRED and nothing erased', async () => {
      const { apiClient, tokenStore, authEvents, SESSION_EXPIRED } = await loadClient()
      seed(tokenStore)
      const expired = vi.fn()
      authEvents.on(SESSION_EXPIRED, expired)
      fetchMock.mockImplementation(route(() => json(503, {})))

      await expect(apiClient('/users/me/')).rejects.toThrow(
        'No se pudo renovar la sesión. Intenta de nuevo.',
      )

      expect(expired).not.toHaveBeenCalled()
      expect(tokenStore.getRefresh()).toBe('ref-1')
    })

    it('allows a new renewal after a previous one finished', async () => {
      const { apiClient, tokenStore } = await loadClient()
      seed(tokenStore)
      fetchMock.mockImplementation(route(() => json(200, { access: 'new' })))
      await apiClient('/a/')
      tokenStore.setTokens({ access: 'old', refresh: 'ref-1' })

      await apiClient('/b/')

      const refreshCalls = fetchMock.mock.calls.filter(
        ([url]) => url === `${API}/token/refresh/`,
      )
      expect(refreshCalls).toHaveLength(2)
    })
  })

  describe('requests that must never be replayed', () => {
    it('does not replay or refresh on a 5xx', async () => {
      const { apiClient, tokenStore, authEvents, SESSION_EXPIRED } = await loadClient()
      tokenStore.setTokens({ access: 'a', refresh: 'r' })
      const expired = vi.fn()
      authEvents.on(SESSION_EXPIRED, expired)
      fetchMock.mockResolvedValue(json(500, { detail: 'Error interno.' }))

      await expect(apiClient('/pos/sales/', { method: 'POST', body: {} })).rejects.toThrow(
        'Error interno.',
      )

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(expired).not.toHaveBeenCalled()
    })

    it('does not replay on a network error', async () => {
      const { apiClient, tokenStore } = await loadClient()
      tokenStore.setTokens({ access: 'a', refresh: 'r' })
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

      await expect(apiClient('/pos/sales/', { method: 'POST', body: {} })).rejects.toThrow(
        'Failed to fetch',
      )

      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('does not treat 403 as an expired session', async () => {
      const { apiClient, tokenStore, authEvents, SESSION_EXPIRED } = await loadClient()
      tokenStore.setTokens({ access: 'a', refresh: 'r' })
      const expired = vi.fn()
      authEvents.on(SESSION_EXPIRED, expired)
      fetchMock.mockResolvedValue(json(403, { detail: 'Sin permiso.' }))

      await expect(apiClient('/x/')).rejects.toThrow('Sin permiso.')

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(expired).not.toHaveBeenCalled()
    })
  })
})
