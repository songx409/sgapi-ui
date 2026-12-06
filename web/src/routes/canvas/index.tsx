import { createFileRoute, notFound, redirect } from '@tanstack/react-router'

import { resolveAuthentication } from '@/lib/auth-session'
import { useAuthStore } from '@/stores/auth-store'

import { InfiniteCanvasPage } from './-workbench'

export const Route = createFileRoute('/canvas/')({
  beforeLoad: async ({ location }) => {
    if (import.meta.env.VITE_CANVAS_ENABLED !== '1') throw notFound()
    await resolveAuthentication()
    const { user, accessToken, session } = useAuthStore.getState().auth
    if (!user || !accessToken || !session) {
      throw redirect({ to: '/sign-in', search: { redirect: location.href } })
    }
  },
  component: InfiniteCanvasPage,
})
