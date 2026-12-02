import type { ProviderId } from '@spotify-confidence/shared-kernel';
import type { SkillName } from '../integrations/skills/const.js';

export type ProviderConfig = {
  id: ProviderId;
  name: string;
  skillName: SkillName;
  packages: {
    npm?: string[];
    pypi?: string[];
    gomod?: string[];
  };
};
