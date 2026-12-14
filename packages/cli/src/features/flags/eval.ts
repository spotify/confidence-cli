import { env } from '@spotify-confidence/core';
import { ENV_VARS, FLAGS_RESOLVE_URL, type JsonObject } from '@spotify-confidence/shared-kernel';
import { resolveClientSecret } from '@features/iam/index.js';
import { extractFlags, markFailed, print } from '@output/index.js';
import { requireAuth } from '@utils/index.js';
import { dryRunGuard } from '@utils/dry-run.js';

type ResolvedFlag = {
  flag?: string;
  variant?: string;
  value?: unknown;
  reason?: string;
};

type ResolveFlagsResponse = {
  resolvedFlags?: ResolvedFlag[];
  resolveToken?: string;
};

function parseContext(raw: unknown): JsonObject {
  if (raw === undefined || raw === '') return {};
  if (typeof raw !== 'string') throw new Error('--context must be a JSON object string.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('--context is not valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('--context must be a JSON object.');
  }
  return parsed as JsonObject;
}

function normalizeFlagResource(flagKey: string): string {
  return flagKey.startsWith('flags/') ? flagKey : `flags/${flagKey}`;
}

function maskSecret(secret: string): string {
  return secret.length <= 4 ? '****' : `****${secret.slice(-4)}`;
}

export async function evalFlagCmd(argv: Record<string, unknown>): Promise<void> {
  const directSecret = argv.clientSecret as string | undefined;
  const client = argv.client as string | undefined;
  const flagKey = argv.flagKey as string | undefined;
  const apply = Boolean(argv.apply);
  const evaluationContext = parseContext(argv.context);
  const url = env(ENV_VARS.flagsResolveUrl, FLAGS_RESOLVE_URL);

  const baseBody = {
    evaluationContext,
    flags: flagKey ? [normalizeFlagResource(flagKey)] : [],
    apply,
  };

  if (
    dryRunGuard(argv, {
      request: {
        method: 'POST',
        url,
        body: {
          clientSecret: directSecret ? maskSecret(directSecret) : '<from client>',
          ...baseBody,
        },
      },
      ...(client ? { local: { client } } : {}),
    })
  ) {
    return;
  }

  let clientSecret = directSecret;
  if (!clientSecret) {
    if (!client) {
      markFailed('Provide either --client-secret or --client.');
      return;
    }
    const token = await requireAuth(argv.profile as string | undefined);
    if (!token) return;
    const lookedUp = await resolveClientSecret(token, client);
    if (!lookedUp.ok) {
      markFailed(lookedUp.error.message);
      return;
    }
    clientSecret = lookedUp.data;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientSecret, ...baseBody }),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { message?: string };
    markFailed(`Flag evaluation failed (${res.status}): ${errBody.message ?? res.statusText}`);
    return;
  }

  const data = (await res.json()) as ResolveFlagsResponse;
  const rows = (data.resolvedFlags ?? []).map((entry) => ({
    flag: (entry.flag ?? '').replace(/^flags\//, ''),
    variant: entry.variant ?? '',
    value: entry.value === undefined ? '' : JSON.stringify(entry.value),
    reason: entry.reason ?? '',
  }));

  print({
    data: rows,
    json: data,
    columns: [
      { key: 'flag', header: 'Flag' },
      { key: 'variant', header: 'Variant' },
      { key: 'value', header: 'Value' },
      { key: 'reason', header: 'Reason' },
    ],
    flags: extractFlags(argv),
  });
}
