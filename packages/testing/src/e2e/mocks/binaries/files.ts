/** Filename the mock IDE binary writes the chat prompt to. */
export const CHAT_PROMPT_FILE = '.e2e-chat-prompt';

/** Filename the mock IDE binary writes the onboarding invocation JSON to. */
export const ONBOARDING_INVOCATION_FILE = '.e2e-onboarding-invocation';

/**
 * Mock-script code: `resolvePrompt(arg)` turns the CLI's "Read <file> and follow the instructions
 * in it." argument into that file's text, as a real agent would read it.
 */
export const RESOLVE_PROMPT_SNIPPET = `
function resolvePrompt(arg) {
  const match = /^Read (\\S+) and follow the instructions in it\\.$/.exec(arg || '');
  return match ? fs.readFileSync(path.join(process.cwd(), match[1]), 'utf-8') : arg || '';
}
`;
