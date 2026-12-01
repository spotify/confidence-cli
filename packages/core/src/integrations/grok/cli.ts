import { PLUGIN_REPO_SLUG } from '@spotify-confidence/shared-kernel';

export const GROK_CLI = 'grok';
export const GROK_INSTALL_HINT = 'curl -fsSL https://x.ai/cli/install.sh | bash';

/** Grok names a marketplace after its repository. */
export const GROK_MARKETPLACE = PLUGIN_REPO_SLUG.split('/')[1];
