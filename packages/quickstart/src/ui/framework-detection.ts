import { detectFramework, type FrameworkConfig } from '@spotify-confidence/core';
import { store } from './store.js';
import { failed } from './lib/log-messages.js';
import { log } from './logger.js';
import type { ScreenId } from './lib/session.js';

/** Shown and sent to the agent when the framework could not be determined. */
export const FALLBACK_FRAMEWORK_NAME = 'React';

/**
 * Detects the project's framework and records it in the session, even if the
 * screen that asked has since been left. Resolves to null when nothing is
 * detected or detection fails.
 */
export async function detectAndStoreFramework(
  projectDir: string,
  screen: ScreenId,
): Promise<FrameworkConfig | null> {
  try {
    const fw = await detectFramework(projectDir);
    if (fw) store.setFramework(fw.id, 'detected');
    return fw;
  } catch (err) {
    log(screen, failed('Detect framework', err));
    return null;
  }
}
