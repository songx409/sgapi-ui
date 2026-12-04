/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { afterEach, expect, it, vi } from 'vitest'

import { applyFaviconToDom } from '../dom-utils'
import { getSiteBrandLogo } from '../site-design'

afterEach(() => {
  document.head
    .querySelectorAll('link[rel~="icon"]')
    .forEach((link) => link.remove())
  vi.unstubAllEnvs()
})

it('keeps the editorial icon when cached or refreshed logos are applied', () => {
  vi.stubEnv('VITE_SITE_DESIGN', 'editorial')

  applyFaviconToDom('/logo.png')
  applyFaviconToDom('/custom-logo.png')

  const links = document.head.querySelectorAll('link[rel="icon"]')
  expect(links).toHaveLength(1)
  expect(links[0]).toHaveAttribute('href', '/sgapi-mark.svg')
})

it('uses the editorial mark for page logos without relying on the stored value', () => {
  vi.stubEnv('VITE_SITE_DESIGN', 'editorial')

  expect(getSiteBrandLogo('/custom-logo.png')).toBe('/sgapi-mark.svg')
})

it.each(['', 'control-room', 'signal'])(
  'keeps the configured page and tab logos outside editorial (%s)',
  (design) => {
    vi.stubEnv('VITE_SITE_DESIGN', design)

    expect(getSiteBrandLogo('/custom-logo.png')).toBe('/custom-logo.png')
    applyFaviconToDom('/custom-logo.png')
    expect(document.head.querySelector('link[rel="icon"]')).toHaveAttribute(
      'href',
      '/custom-logo.png'
    )
  }
)
