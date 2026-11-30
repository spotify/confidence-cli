import type { IdeId } from '@spotify-confidence/shared-kernel';
import { launchChatSession } from '@integrations/chat.js';
import { createMockIntegration } from './mock-integration.js';

const mockIntegration = createMockIntegration();

vi.mock('../../src/integrations/registry.js', () => ({
  getIntegration: (_id: IdeId) => mockIntegration,
}));

describe('launchChatSession', () => {
  it('launches the IDE chat with the prompt, project dir and auth token', () => {
    launchChatSession({
      ide: 'claude',
      systemPrompt: 'hello',
      projectDir: '/project',
      token: 'tok_123',
    });

    expect(mockIntegration.launchChat).toHaveBeenCalledWith({
      systemPrompt: 'hello',
      cwd: '/project',
      token: 'tok_123',
    });
  });
});
