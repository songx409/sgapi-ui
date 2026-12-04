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
import { spawnSync } from 'node:child_process'

const siteDesign = process.argv[2]
const allowedDesigns = new Set(['editorial', 'control-room', 'signal'])

if (!allowedDesigns.has(siteDesign)) {
  console.error('Choose one site design: editorial, control-room, signal')
  process.exit(1)
}

const result = spawnSync(
  process.execPath,
  ['run', 'build', ...process.argv.slice(3)],
  {
    stdio: 'inherit',
    env: { ...process.env, VITE_SITE_DESIGN: siteDesign },
  }
)

if (result.error) throw result.error
process.exitCode = result.status ?? 1
