import { useState } from 'react'
import { EcosystemBadges } from '@/components/EcosystemBadges'
import { HubTabs, type HubTab } from '@/components/HubTabs'
import { PageHeader } from '@/components/PageHeader'
import { SwapPanel } from '@/components/SwapPanel'
import { UniswapPanel } from '@/components/UniswapPanel'

type Provider = 'circle' | 'uniswap'
const TABS: HubTab<Provider>[] = [
  { id: 'circle', label: 'Circle Swap', feature: 'circleSwap' },
  { id: 'uniswap', label: 'Uniswap', feature: 'uniswap' },
]

/** The swap hub: pick Circle Swap or Uniswap. */
export function SwapPage() {
  const [provider, setProvider] = useState<Provider>('circle')
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader />
      <div className="mb-4">
        <EcosystemBadges show={['arc', 'usdc']} />
      </div>
      <HubTabs tabs={TABS} value={provider} onChange={setProvider} label="Swap provider" />
      {provider === 'circle' ? <SwapPanel /> : <UniswapPanel />}
    </div>
  )
}
