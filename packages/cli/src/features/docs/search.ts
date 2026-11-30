import { searchDocumentation } from '@network/index.js';
import { printMcpResult, withSpinner } from '@output/index.js';
import { withCrossCutting } from '@composition';

export const searchDocs = withCrossCutting(async function searchDocs(argv, token) {
  const result = await withSpinner('Searching docs...', () =>
    searchDocumentation(token, argv.query as string, {
      pageToken: argv['page-token'] as string | undefined,
    }),
  );
  printMcpResult(result, argv);
});
