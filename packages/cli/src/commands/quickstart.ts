import { QUICKSTART_BUILDER, launchQuickstart } from '@features/quickstart/index.js';
import { safely } from '@utils/index.js';

export const quickstartCommand = {
  command: 'quickstart',
  describe: 'Launch the interactive Confidence setup wizard',
  builder: QUICKSTART_BUILDER,
  handler: safely(launchQuickstart),
};
