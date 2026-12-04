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
import { useId } from 'react'

// Display lettering drawn for the water hero, not derived from a system font.
const letterforms = (
  <>
    {/* S */}
    <path d='M148 63H143C132 35 111 20 83 20C55 20 39 34 39 56C39 76 55 89 97 102C140 116 160 134 160 162C160 195 132 217 89 217C63 217 38 210 20 199L15 157H20C35 192 58 209 91 209C121 209 141 195 141 173C141 151 123 140 80 126C42 114 22 98 22 70C22 35 48 13 84 13C105 13 126 18 143 27Z' />
    {/* G */}
    <path d='M330 67H325C313 36 290 20 260 20C218 20 195 56 195 115C195 174 222 210 265 210C283 210 299 205 310 197V152C310 139 303 134 280 132V127H350V132C341 134 337 140 337 152V195C319 209 292 217 263 217C203 217 167 176 167 116C167 56 204 13 260 13C283 13 306 18 325 28Z' />
    {/* A */}
    <path d='M414 213H356V208C371 206 379 198 386 182L451 13H457L521 182C528 201 532 206 542 208V213H475V208C494 206 498 199 490 180L476 142H409L394 183C388 200 394 205 414 208ZM412 134H473L441 54Z' />
    {/* P */}
    <path d='M550 16H629C678 16 703 36 703 69C703 106 674 126 629 126H599V186C599 201 604 206 623 208V213H550V208C568 206 573 200 573 186V44C573 29 568 23 550 21ZM599 23V118H625C656 118 675 102 675 69C675 38 658 23 625 23Z' />
    {/* I */}
    <path d='M709 16H782V21C763 23 758 29 758 44V186C758 201 763 206 782 208V213H709V208C727 206 732 201 732 186V44C732 29 727 23 709 21Z' />
  </>
)

export function EditorialWordmark() {
  const finishId = useId()
  return (
    <svg
      className='editorial-display'
      role='img'
      aria-label='SGAPI'
      viewBox='0 0 797 230'
    >
      <defs>
        <linearGradient
          id={finishId}
          gradientUnits='userSpaceOnUse'
          x1='165'
          y1='11'
          x2='213'
          y2='226'
        >
          <stop className='editorial-display-light' />
          <stop offset='.54' className='editorial-display-midtone' />
          <stop offset='1' className='editorial-display-shadow' />
        </linearGradient>
      </defs>
      <g fill={`url(#${finishId})`} fillRule='evenodd'>
        {letterforms}
      </g>
    </svg>
  )
}
