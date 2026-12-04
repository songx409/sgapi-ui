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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { HomeDesign } from '..'

let queryClient: QueryClient

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  })
  queryClient.setQueryData(STATUS_QUERY_KEY, {
    user_agreement_enabled: true,
    privacy_policy_enabled: true,
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.restoreAllMocks()
})

async function renderEditorial(isAuthenticated = false) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <HomeDesign design='editorial' isAuthenticated={isAuthenticated} />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return screen.findByRole('main')
}

it('shows only the landing content, while retaining the legal links and project attribution', async () => {
  const hero = await renderEditorial()
  expect(within(hero).getByRole('heading', { level: 1 })).toBeVisible()
  expect(within(hero).getByRole('img', { name: 'SGAPI' })).toBeVisible()
  expect(screen.getAllByRole('heading')).toHaveLength(1)
  expect(
    screen.queryByRole('button', { name: 'View Pricing' })
  ).not.toBeInTheDocument()
  expect(
    within(hero).getByRole('button', { name: 'Get Started' })
  ).toHaveAttribute('href', '/sign-up')
  const footer = screen.getByRole('contentinfo')
  expect(within(footer).getByRole('link', { name: 'New API' })).toHaveAttribute(
    'href',
    'https://github.com/QuantumNous/new-api'
  )
  expect(
    within(footer).getByRole('link', { name: 'Privacy Policy' })
  ).toHaveAttribute('href', '/privacy-policy')
  expect(
    within(footer).getByRole('link', { name: 'User Agreement' })
  ).toHaveAttribute('href', '/user-agreement')
})

it.each([false, true])(
  'copies the exact visible address (signed in: %s)',
  async (signedIn) => {
    const user = userEvent.setup()
    const hero = await renderEditorial(signedIn)
    if (signedIn) {
      expect(
        within(hero).getByRole('button', { name: 'Go to Dashboard' })
      ).toHaveAttribute('href', '/dashboard')
    }
    expect(
      within(hero).getByText('https://api.songuos.xyz', { exact: true })
    ).toBeVisible()
    await user.click(within(hero).getByRole('button', { name: 'Copy URL' }))
    expect(await navigator.clipboard.readText()).toBe('https://api.songuos.xyz')
    expect(
      await within(hero).findByRole('button', { name: 'Copied' })
    ).toBeVisible()
  }
)
