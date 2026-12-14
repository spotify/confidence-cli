import { isDeepStrictEqual } from 'node:util';

import { apiFailure, isRecord, type ApiResponse } from '@spotify-confidence/core';
import {
  getOperation,
  listOperation,
  renderList,
  type ListOptions,
  type Projection,
  type ResourceType,
  type RestOperation,
} from '@network/rest/index.js';
import { CLIENTS, resolveClient } from './clients.js';

const VISIBLE_SECRET_CHARS = 4;

function credentialsOf(client: string): ResourceType {
  return { service: 'iam', collection: `${client}/credentials`, field: 'clientCredentials' };
}

/** Shows only the last few characters of a secret, so it can be told apart but not copied. */
export function maskSecret(secret: string): string {
  return secret.length <= VISIBLE_SECRET_CHARS
    ? '*'.repeat(secret.length)
    : `${'*'.repeat(8)}${secret.slice(-VISIBLE_SECRET_CHARS)}`;
}

const maskedCredential: Projection = (credential) => {
  const clientSecret = credential.clientSecret;
  if (!isRecord(clientSecret) || typeof clientSecret.secret !== 'string') return credential;
  return {
    ...credential,
    clientSecret: { ...clientSecret, secret: maskSecret(clientSecret.secret) },
  };
};

/** Puts the secret in its own column, so the table doesn't print the nested object. */
const withSecretColumn: Projection = (credential) => {
  const clientSecret = credential.clientSecret;
  return isRecord(clientSecret) && typeof clientSecret.secret === 'string'
    ? { ...credential, secret: clientSecret.secret }
    : credential;
};

export function listClientsOperation(options: ListOptions): RestOperation {
  return listOperation(CLIENTS, options);
}

export function getClientOperation(name: string): RestOperation {
  return getOperation(CLIENTS, name);
}

/** Lists a client's credentials. The client is `clients/<id>` or its display name. */
export function listCredentialsOperation(
  client: string,
  options: ListOptions & { showSecrets: boolean },
): RestOperation {
  const project: Projection = options.showSecrets ? (c) => c : maskedCredential;
  const qualified = client.startsWith(`${CLIENTS.collection}/`);
  const shown = listOperation(credentialsOf(qualified ? client : 'clients/{client}'), options);
  const table = renderList('clientCredentials', ['name', 'displayName', 'secret', 'lastSeenTime']);
  return {
    ...shown,
    ...(qualified ? {} : { local: { ...shown.local, client } }),
    render: (data, flags) => {
      if (!isRecord(data) || !Array.isArray(data.clientCredentials)) return table(data, flags);
      const rows = data.clientCredentials.filter(isRecord) as Parameters<Projection>[0][];
      table({ ...data, clientCredentials: rows.map(withSecretColumn) }, flags);
    },
    run: async (token) => {
      const resolved = await resolveClient(token, client);
      if (!resolved.ok) return resolved;
      return listOperation(credentialsOf(resolved.data), options, project).run(token);
    },
  };
}

/** Only choose a credential automatically when the environment scope is unambiguous. */
export async function resolveClientSecret(
  token: string,
  client: string,
): Promise<ApiResponse<string>> {
  const res = await listCredentialsOperation(client, { all: true, showSecrets: true }).run(token);
  if (!res.ok) return res;
  const data = res.data;
  const list =
    isRecord(data) && Array.isArray(data.clientCredentials) ? data.clientCredentials : [];
  let secret: string | undefined;
  let scope: Set<string> | undefined;
  for (const entry of list) {
    if (!isRecord(entry) || !isRecord(entry.clientSecret)) continue;
    const candidate = entry.clientSecret.secret;
    if (typeof candidate !== 'string' || !candidate) continue;
    const environments = new Set<string>(
      Array.isArray(entry.environments) ? entry.environments : [],
    );
    if (scope && !isDeepStrictEqual(scope, environments)) {
      return apiFailure(
        `Credentials for "${client}" target different environments. Specify --client-secret.`,
      );
    }
    scope = environments;
    secret ??= candidate;
  }
  if (!secret) return apiFailure(`No client secret found for "${client}".`);
  return { ok: true, data: secret };
}
