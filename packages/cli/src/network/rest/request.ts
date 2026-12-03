import { apiFailure, requireString } from '@spotify-confidence/core';
import { confirmOrForce, extractFlags } from '@output/index.js';
import { dryRunGuard, printApiError, requireAuth } from '@utils/index.js';
import type { RestOperation } from './operations.js';
import { renderRecord } from './render.js';

export async function runRestOperation(
  argv: Record<string, unknown>,
  build: () => RestOperation,
): Promise<void> {
  try {
    const operation = build();
    const { request, local } = operation;
    if (dryRunGuard(argv, local ? { request, local } : { request })) return;
    if (operation.confirm !== undefined && !(await confirmOrForce(argv, operation.confirm))) return;

    const profile =
      argv.profile === undefined ? undefined : requireString(argv.profile, '--profile');
    const token = await requireAuth(profile);
    if (!token) return;
    const result = await operation.run(token);
    if (!result.ok) {
      printApiError(result);
      return;
    }
    (operation.render ?? renderRecord)(result.data, extractFlags(argv));
  } catch (err) {
    printApiError(apiFailure(err instanceof Error ? err.message : 'Data request failed.'));
  }
}
