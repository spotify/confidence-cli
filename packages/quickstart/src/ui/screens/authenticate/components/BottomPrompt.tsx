import type { AuthMode } from '@spotify-confidence/shared-kernel';
import { PromptPanel } from '../../../components/PromptPanel.js';
import type { AuthPhase } from '../useAuthFlow.js';
import { CHOOSE_OPTIONS, EXISTING_OPTIONS, FAIL_OPTIONS } from '../actions.js';

type BottomPromptProps = {
  phase: AuthPhase;
  workspace: string | null;
  pasteAttempt: number;
  onPaste: (text: string) => void;
  onUseExisting: () => void;
  onStart: (mode: AuthMode) => void;
  onRetry: () => void;
  onQuit: () => void;
  onCancelBrowser: () => void;
};

export function BottomPrompt({
  phase,
  workspace,
  pasteAttempt,
  onPaste,
  onUseExisting,
  onStart,
  onRetry,
  onQuit,
  onCancelBrowser,
}: BottomPromptProps) {
  switch (phase) {
    case 'has-existing':
      return (
        <PromptPanel
          mode="select"
          status={`Found existing account${workspace ? ` (${workspace})` : ''}. What would you like to do?`}
          options={EXISTING_OPTIONS}
          onSelect={(value) => {
            if (value === 'use-existing') onUseExisting();
            else onStart(value);
          }}
        />
      );
    case 'choose-action':
      return (
        <PromptPanel
          mode="select"
          status="We'll open your browser. How do you want to continue?"
          options={CHOOSE_OPTIONS}
          onSelect={onStart}
        />
      );
    case 'failed':
      return (
        <PromptPanel
          mode="select"
          status="Authentication failed."
          options={FAIL_OPTIONS}
          onSelect={(value) => {
            if (value === 'retry') onRetry();
            else onQuit();
          }}
        />
      );
    case 'waiting-browser':
      return (
        <PromptPanel
          key={pasteAttempt}
          mode="input"
          status="Waiting for browser authentication..."
          placeholder="Or paste the localhost:8084/callback address here"
          onSubmit={onPaste}
          onCancel={onCancelBrowser}
        />
      );
    case 'checking':
    case 'authenticated':
      return null;
    default: {
      const _exhaustive: never = phase satisfies never;
      throw new Error(`Unhandled phase: ${_exhaustive}`);
    }
  }
}
