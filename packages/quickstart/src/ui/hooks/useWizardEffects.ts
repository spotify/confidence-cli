import { createContext, useContext } from 'react';
import { realEffects, type WizardEffects } from '../lib/effects/index.js';

export const EffectsContext = createContext<WizardEffects>(realEffects);

export function useWizardEffects(): WizardEffects {
  return useContext(EffectsContext);
}
