import { useSession } from '../../store.js';

export function useSkippedOnboarding() {
  const { codeChanges } = useSession();
  return codeChanges.length === 0;
}
