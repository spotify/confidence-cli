import { runUpdate } from '@features/update/index.js';
import { safely } from '@utils/index.js';

export const updateCommand = {
  command: 'update',
  describe: 'Update the Confidence CLI to the latest version',
  handler: safely(runUpdate),
};
