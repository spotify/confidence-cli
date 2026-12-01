// Lightweight entry (no Ink/React) so `confidence` can register the wizard's options eagerly
// and import the TUI only when it launches. Relative import: consumers don't share our aliases.
export { LAUNCH_OPTIONS, toTuiOptions } from './commands/options.js';
