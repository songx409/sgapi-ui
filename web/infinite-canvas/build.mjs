import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const revision = 'a848b4694c81409992bff6950a188a8c97ec6e1b'
const archiveHash = 'a18bfff29e34b8566e81ca6909f7062012c44871621a9a7021a498e898b99591'
const upstream = join(here, '.cache', revision)
const archive = join(here, '.cache', `${revision}.tar.gz`)
const output = join(here, '.public', 'canvas-workbench')

function run(command, args, options = {}) {
  // npm's Windows entry point is a cmd shim. All arguments here are literal.
  const result = spawnSync(command, args, { stdio: 'inherit', ...options })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status}`)
}

await mkdir(upstream, { recursive: true })
let bytes = await readFile(archive).catch((error) => {
  if (error.code !== 'ENOENT') throw error
})
if (!bytes) {
  const response = await fetch(`https://codeload.github.com/basketikun/infinite-canvas/tar.gz/${revision}`)
  if (!response.ok) throw new Error(`Canvas download failed (${response.status})`)
  bytes = Buffer.from(await response.arrayBuffer())
}
if (createHash('sha256').update(bytes).digest('hex') !== archiveHash) {
  throw new Error('Canvas source archive checksum mismatch')
}
await writeFile(archive, bytes)
run('tar', ['-xzf', archive, '--strip-components=1', '-C', upstream])

await import('./prepare-upstream.mjs').then(({ prepareUpstream }) => prepareUpstream(upstream, here))

const pnpm = ['--yes', 'pnpm@12.6.0', '--filter', '@infinite-canvas/web...']
run('npx', [...pnpm, 'install', '--frozen-lockfile', '--ignore-scripts'], {
  cwd: upstream,
  shell: process.platform === 'win32',
})
run('npx', ['--yes', 'pnpm@12.6.0', '--filter', '@infinite-canvas/web', 'exec', 'vite', 'build', '--outDir', output, '--emptyOutDir'], {
  cwd: upstream,
  shell: process.platform === 'win32',
  env: { ...process.env, VITE_BASE: '/canvas-workbench/' },
})
await copyFile(join(here, 'LICENSE'), join(output, 'LICENSE'))

await rename(join(output, 'index.html'), join(output, 'workbench.html'))
