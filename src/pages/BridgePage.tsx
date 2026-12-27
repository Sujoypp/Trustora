import { useState } from 'react'
import { AcrossNotice } from '@/components/AcrossNotice'
import { BridgePanel } from '@/components/BridgePanel'
import { EcosystemBadges } from '@/components/EcosystemBadges'
import { HubTabs, type HubTab } from '@/components/HubTabs'
import { LifiPanel } from '@/components/LifiPanel'
import { PageHeader } from '@/components/PageHeader'

type Provider = 'cctp' | 'lifi' | 'across'
const TABS: HubTab<Provider>[] = [
  { id: 'cctp', label: 'CCTP V2', feature: 'cctp' },
  { id: 'lifi', label: 'LI.FI', feature: 'lifi' },
  { id: 'across', label: 'Across', feature: 'across' },
]

/** The bridge hub: Circle CCTP V2, LI.FI routes, and an honest note about Across. */
export function BridgePage() {
  const [provider, setProvider] = useState<Provider>('cctp')
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader />
      <div className="mb-4">
        <EcosystemBadges show={['arc', 'cctp']} />
      </div>
      <HubTabs tabs={TABS} value={provider} onChange={setProvider} label="Bridge provider" />
      {provider === 'cctp' && <BridgePanel />}
      {provider === 'lifi' && <LifiPanel />}
      {provider === 'across' && <AcrossNotice />}
    </div>
  )
}
