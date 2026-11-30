import { listRecordingPolicies } from '@network/index.js';
import { extractFlags, parseMcpJson, print } from '@output/index.js';
import { withCrossCutting } from '@composition';

type PolicyRow = {
  name: string;
  displayName: string;
  clients: string;
};

type ListResponse = {
  recordingPolicies: Array<{ name: string; displayName: string; clients: string[] }>;
  nextPageToken: string;
};

export const listPolicies = withCrossCutting(async function listPolicies(argv, token) {
  const result = await listRecordingPolicies(token, {
    pageToken: argv['page-token'] as string | undefined,
  });
  const data = parseMcpJson<ListResponse>(result);
  if (!data) return;

  const policies = data.recordingPolicies ?? [];

  print<PolicyRow>({
    data: policies.map((p) => ({
      name: p.name,
      displayName: p.displayName || '(unnamed)',
      clients: (p.clients ?? []).join(', '),
    })),
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'displayName', header: 'Display Name', width: 20 },
      { key: 'clients', header: 'Clients' },
    ],
    json: policies.map((p) => ({
      name: p.name,
      displayName: p.displayName || '',
      clients: p.clients ?? [],
    })),
    nextPageToken: data.nextPageToken,
    flags: extractFlags(argv),
    empty: 'No recording policies found.',
  });
});
