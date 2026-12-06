import { useCallback, useRef, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { AuthenticatedLayout } from '@/components/layout/components/authenticated-layout'
import { api } from '@/lib/api'
import { getServerErrorMessage } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

const workbenchPath = '/canvas-workbench/workbench.html'

type Envelope = { success: boolean; data?: unknown }

export function InfiniteCanvasPage() {
  const account = useAuthStore((state) => state.auth.user?.id)
  const session = useAuthStore((state) => state.auth.session?.sid)
  if (!account || !session) return null
  return (
    <AuthenticatedLayout fullHeight>
      <CanvasWorkbench
        key={`${account}:${session}`}
        account={account}
        session={session}
      />
    </AuthenticatedLayout>
  )
}

function CanvasWorkbench({
  account,
  session,
}: {
  account: number
  session: string
}) {
  const { t } = useTranslation()
  const disconnect = useRef<(() => void) | undefined>(undefined)
  const frameRef = useCallback((node: HTMLIFrameElement | null) => {
    if (node) return () => disconnect.current?.()
  }, [])

  function connect(event: SyntheticEvent<HTMLIFrameElement>) {
    disconnect.current?.()
    const frame = event.currentTarget.contentWindow
    if (!frame) return
    try {
      if (frame.location.pathname !== workbenchPath) return
    } catch {
      return
    }
    // Use the configured origin as the target even if the frame was navigated elsewhere.
    const { port1, port2 } = new MessageChannel()
    const controller = new AbortController()
    disconnect.current = () => {
      controller.abort()
      port1.close()
    }
    const canRespond = () => {
      const auth = useAuthStore.getState().auth
      return (
        !controller.signal.aborted &&
        auth.user?.id === account &&
        auth.session?.sid === session
      )
    }

    port1.addEventListener('message', async (event: MessageEvent<unknown>) => {
      const request = event.data as { id?: number; operation?: string } | null
      if (!request || !Number.isSafeInteger(request.id) || !canRespond()) return
      const { id, operation } = request
      if (operation !== 'models' && operation !== 'token') return
      try {
        const response = await api.request<Envelope>({
          url:
            operation === 'models' ? '/api/canvas/models' : '/api/canvas/token',
          method: operation === 'models' ? 'GET' : 'POST',
          signal: controller.signal,
          skipErrorHandler: true,
        })
        const envelope = response.data
        if (!envelope.success) throw new Error(getServerErrorMessage(envelope))
        const data =
          operation === 'models'
            ? envelope.data
            : (envelope.data as { key?: string })?.key
        if (
          operation === 'token' &&
          (typeof data !== 'string' || !data.startsWith('sk-'))
        ) {
          throw new Error(t('Unable to prepare the canvas token'))
        }
        if (!canRespond()) return
        port1.postMessage({ id, ok: true, data })
      } catch (error) {
        if (canRespond()) {
          port1.postMessage({
            id,
            ok: false,
            error: getServerErrorMessage(error),
          })
        }
      }
    })
    port1.start()
    frame.postMessage(
      { type: 'newapi-canvas:connect', account },
      window.location.origin,
      [port2]
    )
  }

  // The pinned, first-party workbench needs same-origin storage and relay access.
  return (
    // oxlint-disable-next-line react/iframe-missing-sandbox
    <iframe
      ref={frameRef}
      className='min-h-0 w-full flex-1 border-0'
      title={t('Infinite Canvas')}
      src={workbenchPath}
      referrerPolicy='no-referrer'
      onLoad={connect}
    />
  )
}
