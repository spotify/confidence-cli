import { grepDocumentation } from '@network/index.js';
import { printMcpResult, withSpinner } from '@output/index.js';
import { withCrossCutting } from '@composition';

export const grepDocs = withCrossCutting(async function grepDocs(argv, token) {
  const result = await withSpinner('Searching docs...', () =>
    grepDocumentation(token, argv.pattern as string),
  );
  printMcpResult(result, argv);
});
