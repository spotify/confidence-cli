import { useSession } from '../../store.js';

export function useSkippedOnboarding(): boolean {
  return useSession().onboardingOutcome !== 'completed';
}
