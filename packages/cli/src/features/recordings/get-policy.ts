import { getRecordingPolicy } from '@network/index.js';
import { extractFlags, isJsonOutput, message, parseMcpJson, print } from '@output/index.js';
import { withCrossCutting } from '@composition';

type PolicyDetail = {
  name: string;
  displayName: string;
  clients: string[];
  rules: Array<{ name: string; displayName: string; enabled: boolean }>;
};

export const getPolicy = withCrossCutting(async function getPolicy(argv, token) {
  const data = parseMcpJson<PolicyDetail>(await getRecordingPolicy(token, argv.policy as string));
  if (!data) return;

  const flags = extractFlags(argv);

  print({
    data: {
      Name: data.name,
      'Display Name': data.displayName || '(unnamed)',
      Clients: (data.clients ?? []).join(', '),
    },
    json: {
      name: data.name,
      displayName: data.displayName || '',
      clients: data.clients ?? [],
      rules: data.rules ?? [],
    },
    flags,
  });

  if (isJsonOutput(flags)) return;

  if (!data.rules?.length) {
    message('\nNo rules configured.');
    return;
  }

  message('');
  message('Rules:');
  print({
    data: data.rules.map((r) => ({
      name: r.name,
      displayName: r.displayName || '(unnamed)',
      enabled: r.enabled ? 'yes' : 'no',
    })),
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'displayName', header: 'Display Name', width: 20 },
      { key: 'enabled', header: 'Enabled', width: 7 },
    ],
    flags,
    empty: 'No rules.',
  });
});
