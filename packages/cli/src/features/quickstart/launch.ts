import { LAUNCH_OPTIONS, toTuiOptions } from '@spotify-confidence/quickstart/launch';

export const QUICKSTART_BUILDER = LAUNCH_OPTIONS;

export async function launchQuickstart(
  argv: Record<string, unknown>,
  defaults?: { features?: string[] },
) {
  const { startTui } = await import('@spotify-confidence/quickstart');
  await startTui(toTuiOptions(argv, defaults));
}
