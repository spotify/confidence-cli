import { getContextSchema } from '@network/index.js';
import { extractFlags, parseMcpJson, print } from '@output/index.js';
import { withCrossCutting } from '@composition';

type ContextField = {
  name: string;
  type: string;
  isEntity: boolean;
};

type SchemaResponse = {
  fields: ContextField[];
};

export const showTargetingKeys = withCrossCutting(async function showTargetingKeys(argv, token) {
  const data = parseMcpJson<SchemaResponse>(await getContextSchema(token, argv.client as string));
  if (!data) return;

  print({
    data: (data.fields ?? []).map((f) => ({
      name: f.name,
      type: f.type,
      entity: f.isEntity ? 'yes' : 'no',
    })),
    columns: [
      { key: 'name', header: 'Field Name' },
      { key: 'type', header: 'Type', width: 10 },
      { key: 'entity', header: 'Entity', width: 6 },
    ],
    flags: extractFlags(argv),
    empty: 'No context fields found.',
  });
});
