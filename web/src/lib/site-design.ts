/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
export const EDITORIAL_BRAND_MARK = '/sgapi-mark.svg'

export const SITE_DESIGNS = ['editorial', 'control-room', 'signal'] as const

export type SiteDesign = (typeof SITE_DESIGNS)[number]

function isSiteDesign(value: string | undefined): value is SiteDesign {
  return SITE_DESIGNS.some((design) => design === value)
}

export function getSiteDesign(): SiteDesign | undefined {
  const configuredDesign = import.meta.env.VITE_SITE_DESIGN
  return isSiteDesign(configuredDesign) ? configuredDesign : undefined
}

export function getSiteBrandLogo(configuredLogo: string): string {
  return getSiteDesign() === 'editorial' ? EDITORIAL_BRAND_MARK : configuredLogo
}

export function applySiteDesign() {
  const design = getSiteDesign()
  if (design) document.body.dataset.siteDesign = design
}
