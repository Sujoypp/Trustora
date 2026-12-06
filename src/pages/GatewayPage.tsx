import { EcosystemBadges } from '@/components/EcosystemBadges'
import { GatewayPanel } from '@/components/GatewayPanel'
import { PageHeader } from '@/components/PageHeader'

export function GatewayPage() {
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader />
      <div className="mb-4">
        <EcosystemBadges show={['arc', 'usdc', 'cctp']} />
      </div>
      <GatewayPanel />
    </div>
  )
}
