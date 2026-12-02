import { requireString } from '@spotify-confidence/core';
import {
  checkHint,
  getResource,
  readResource,
  runRestOperation,
  sendOnce,
  type RestCall,
} from '@network/rest/index.js';
import { resolveClient } from '@features/iam/index.js';
import { FLAGS, flagName } from './rest.js';

export async function toggleFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const name = flagName(argv);
    const enabled = argv.on === true;
    const client = requireString(argv.client, '--client');
    const request: RestCall = {
      method: 'PATCH',
      path: `/v1/${name}`,
      params: { updateMask: 'clients' },
    };
    return {
      request,
      local: { client, enabled },
      run: async (token) => {
        const resolved = await resolveClient(token, client);
        if (!resolved.ok) return resolved;
        const flag = await getResource(token, FLAGS, name);
        if (!flag.ok) return flag;

        const clients = (flag.data.clients as string[] | undefined) ?? [];
        if (clients.includes(resolved.data) === enabled) return flag;
        const next = enabled
          ? [...clients, resolved.data]
          : clients.filter((existing) => existing !== resolved.data);
        return sendOnce(
          token,
          FLAGS.service,
          { ...request, body: { clients: next } },
          {
            read: (data) => readResource(FLAGS, data, name),
            check: checkHint(FLAGS, name),
          },
        );
      },
    };
  });
}
