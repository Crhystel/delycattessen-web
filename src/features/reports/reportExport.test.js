import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveBlob } from './reportExport'

describe('saveBlob', () => {
  afterEach(() => {
    delete URL.createObjectURL
    delete URL.revokeObjectURL
  })

  it('downloads the blob through a temporary link and cleans up', () => {
    URL.createObjectURL = vi.fn(() => 'blob:fake-url')
    URL.revokeObjectURL = vi.fn()
    let clicked
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function () {
        clicked = { href: this.href, download: this.download, attached: this.isConnected }
      })
    const blob = new Blob(['data'])

    saveBlob('reporte.pdf', blob)

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
    expect(click).toHaveBeenCalledTimes(1)
    expect(clicked).toEqual({ href: 'blob:fake-url', download: 'reporte.pdf', attached: true })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake-url')
    expect(document.querySelector('a[download]')).toBeNull()
  })
})
