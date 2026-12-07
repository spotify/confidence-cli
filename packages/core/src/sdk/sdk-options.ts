import type { FrameworkId } from '../frameworks/types.js';

type SdkId = 'react' | 'typescript' | 'javascript' | 'swift' | 'kotlin' | 'java' | 'python' | 'go';

export type SdkOption = {
  id: SdkId;
  label: string;
};

export const SDK_OPTIONS: SdkOption[] = [
  { id: 'react', label: 'React' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'swift', label: 'Swift' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
];

/** The SDK option a detected framework is set up with. */
const FRAMEWORK_SDK: Record<FrameworkId, SdkId> = {
  react: 'react',
  nextjs: 'react',
  node: 'typescript',
  python: 'python',
  go: 'go',
  kotlin: 'kotlin',
  java: 'java',
  swift: 'swift',
};

/** Finds the SDK option for an SDK id or a detected framework id. */
export function findSdk(id: string): SdkOption | undefined {
  const sdkId = FRAMEWORK_SDK[id as FrameworkId] ?? id;
  return SDK_OPTIONS.find((s) => s.id === sdkId);
}

export const BROWSER_PLATFORMS = new Set(['react', 'nextjs', 'javascript', 'typescript']);
