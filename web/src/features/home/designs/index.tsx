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
import { Link } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Box,
  Layers3,
  Workflow,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Footer } from '@/components/layout/components/footer'
import { Button } from '@/components/ui/button'
import { CTA, Features, HowItWorks, Stats } from '@/features/home/components'
import { HeroTerminalDemo } from '@/features/home/components/hero-terminal-demo'
import { useSystemConfig } from '@/hooks/use-system-config'
import type { SiteDesign } from '@/lib/site-design'

import { EditorialWordmark } from './editorial-wordmark'
import { WaterField } from './water-field'

interface DesignProps {
  isAuthenticated: boolean
}

function GatewayHeading() {
  const { t } = useTranslation()
  return (
    <h1>
      <span>{t('Unified API Gateway for')}</span>{' '}
      <span>{t('Vast Range of AI Models')}</span>
    </h1>
  )
}

function GatewayDescription() {
  const { t } = useTranslation()
  return (
    <p className='gateway-description'>
      {t(
        'Access a vast selection of models via a standard, unified API protocol. Power AI applications, manage digital assets, and connect the Future.'
      )}
    </p>
  )
}

const EDITORIAL_API_BASE_URL = 'https://api.songuos.xyz'

function HomeActions({
  isAuthenticated,
  apiBaseUrl,
}: DesignProps & { apiBaseUrl?: string }) {
  const { t } = useTranslation()
  return (
    <div className='home-actions'>
      <Button
        size='lg'
        render={<Link to={isAuthenticated ? '/dashboard' : '/sign-up'} />}
      >
        {isAuthenticated ? t('Go to Dashboard') : t('Get Started')}
        <ArrowRight aria-hidden='true' />
      </Button>
      {apiBaseUrl && (
        <div className='editorial-endpoint'>
          <div className='editorial-endpoint-copy'>
            <span>{t('API Base URL')}</span>
            <code>{apiBaseUrl}</code>
          </div>
          <CopyButton
            value={apiBaseUrl}
            notify
            size='sm'
            variant='outline'
            aria-label={t('Copy URL')}
            className='editorial-copy-button'
          >
            {t('Copy')}
          </CopyButton>
        </div>
      )}
      {!apiBaseUrl && !isAuthenticated && (
        <Button size='lg' variant='outline' render={<Link to='/pricing' />}>
          {t('View Pricing')}
        </Button>
      )}
    </div>
  )
}

function Editorial({ isAuthenticated }: DesignProps) {
  const { t } = useTranslation()
  const { systemName } = useSystemConfig()
  return (
    <main className='editorial-hero'>
      <div className='editorial-art'>
        <WaterField />
        <div className='editorial-lockup'>
          <EditorialWordmark />
          <span className='editorial-wordmark' aria-hidden='true'>
            {systemName}
          </span>
        </div>
      </div>
      <p className='editorial-caption'>
        {t('AI Application Infrastructure Foundation')}
      </p>
      <div className='editorial-intro'>
        <div>
          <GatewayHeading />
          <GatewayDescription />
        </div>
        <HomeActions
          isAuthenticated={isAuthenticated}
          apiBaseUrl={EDITORIAL_API_BASE_URL}
        />
      </div>
    </main>
  )
}

function ControlRoom({ isAuthenticated }: DesignProps) {
  const { t } = useTranslation()
  const { systemName } = useSystemConfig()
  return (
    <>
      <section className='workbench-hero'>
        <div className='workbench-label'>
          <span /> {t('AI Application Infrastructure Foundation')}{' '}
          <span className='workbench-rule' /> <code>API / v1</code>
        </div>
        <div className='workbench-grid'>
          <div className='workbench-copy'>
            <h1>
              <span>{systemName}</span>{' '}
              <span>{t('Vast Range of AI Models')}</span>
            </h1>
            <GatewayDescription />
            <HomeActions isAuthenticated={isAuthenticated} />
          </div>
          <div className='workbench-demo'>
            <HeroTerminalDemo />
          </div>
        </div>
        <div
          className='workbench-protocols'
          aria-label={t('Multi-protocol Compatible')}
        >
          <span>OpenAI</span>
          <span>Claude</span>
          <span>Gemini</span>
          <span>SDK / HTTP</span>
        </div>
      </section>
      <div className='workbench-guide'>
        <HowItWorks />
      </div>
      <Stats />
      <Features />
      <CTA isAuthenticated={isAuthenticated} />
    </>
  )
}

function Signal({ isAuthenticated }: DesignProps) {
  const { t } = useTranslation()
  return (
    <>
      <div className='signal-frame'>
        <section className='signal-hero'>
          <div className='signal-caption'>
            <span>01 / API</span>
            <span>{t('AI Application Infrastructure Foundation')}</span>
            <ArrowDownRight size={18} aria-hidden='true' />
          </div>
          <div className='signal-copy'>
            <GatewayHeading />
            <GatewayDescription />
            <HomeActions isAuthenticated={isAuthenticated} />
          </div>
          <div className='signal-art' aria-hidden='true'>
            <svg viewBox='0 0 440 420' fill='none'>
              <defs>
                <pattern
                  id='signal-grid'
                  width='22'
                  height='22'
                  patternUnits='userSpaceOnUse'
                >
                  <path d='M0 22 V0 H22' stroke='currentColor' opacity='.19' />
                </pattern>
              </defs>
              <path d='M0 0H440V420H0z' fill='url(#signal-grid)' />
              <g transform='translate(220 204)'>
                {[0, 30, 60, 90, 120, 150].map((angle) => (
                  <ellipse
                    key={angle}
                    rx='149'
                    ry='62'
                    transform={`rotate(${angle})`}
                    stroke='currentColor'
                    strokeWidth='1.2'
                  />
                ))}
                <circle r='24' fill='currentColor' />
                <circle
                  r='151'
                  stroke='currentColor'
                  strokeDasharray='2 6'
                  opacity='.65'
                />
                <path
                  d='M-194 0H194M0 -194V194'
                  stroke='currentColor'
                  strokeDasharray='1 5'
                  opacity='.5'
                />
              </g>
            </svg>
            <span>FIG. 01</span>
            <span>1 : N</span>
          </div>
        </section>
        <div className='signal-directory'>
          <Link to='/pricing'>
            <Layers3 aria-hidden='true' />
            <span>{t('Model Pricing')}</span>
            <ArrowUpRight aria-hidden='true' />
          </Link>
          <Link to='/dashboard'>
            <Box aria-hidden='true' />
            <span>{t('Go to Dashboard')}</span>
            <ArrowUpRight aria-hidden='true' />
          </Link>
          <a href='#signal-guide'>
            <Workflow aria-hidden='true' />
            <span>{t('How It Works')}</span>
            <ArrowDown aria-hidden='true' />
          </a>
        </div>
      </div>
      <Features />
      <div id='signal-guide'>
        <HowItWorks />
      </div>
      <div className='signal-example'>
        <HeroTerminalDemo />
      </div>
      <CTA isAuthenticated={isAuthenticated} />
      <Stats />
    </>
  )
}

const homeDesigns = {
  editorial: Editorial,
  'control-room': ControlRoom,
  signal: Signal,
} satisfies Record<SiteDesign, ComponentType<DesignProps>>

export function HomeDesign({
  design,
  isAuthenticated,
}: DesignProps & { design: SiteDesign }) {
  const Design = homeDesigns[design]
  return (
    <div className='home-design' data-home-design={design}>
      <Design isAuthenticated={isAuthenticated} />
      <Footer
        compact={design === 'editorial'}
        className={design === 'editorial' ? 'editorial-footer' : undefined}
      />
    </div>
  )
}
