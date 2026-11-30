import { fail } from '@output/index.js';
import { browserLogin, tryLoadAuthToken } from '@utils/index.js';

export async function resolveAuthToken(opts?: {
  forceNew?: boolean;
  profile?: string;
}): Promise<string | null> {
  try {
    if (!opts?.forceNew) {
      const { token } = await tryLoadAuthToken(opts?.profile);
      if (token) return token;
    }

    const result = await browserLogin(
      opts?.profile,
      'Authentication required. Opening browser... (Ctrl+C to cancel)',
    );
    return result.accessToken;
  } catch (err) {
    fail(`Authentication failed: ${(err as Error).message}`);
    return null;
  }
}
