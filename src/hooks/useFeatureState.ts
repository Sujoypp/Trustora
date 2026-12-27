import { useEscrowDeployment } from '@/hooks/useEscrow'
import { FEATURES, type FeatureId, type FeatureState } from '@/lib/featureStatus'

/** The honest state of a feature. Escrow-dependent features are only Live once the contract passes its checks. */
export function useFeatureState(id: FeatureId): FeatureState {
  const escrow = useEscrowDeployment()
  if (id === 'escrow') return escrow.state === 'ready' ? 'live' : 'setup'
  return FEATURES[id].state
}
