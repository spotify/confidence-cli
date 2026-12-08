export type CheckResult = {
  name: string;
  found: boolean;
  version?: string;
  /** Optional tools never block setup: the wizard warns and lets the user continue. */
  optional?: boolean;
  /** What the tool is used for, shown when it is missing. */
  purpose?: string;
  /** A command that installs the tool on this machine, shown when it is missing. */
  installHint?: string;
};
