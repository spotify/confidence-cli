import type { Region } from '@spotify-confidence/shared-kernel';

export type LoginMethod = 'google' | 'password' | 'both';

export type NewAccount = {
  /** Unique workspace name; used in URLs and to log in. */
  loginId: string;
  displayName: string;
  region: Region;
  loginMethod: LoginMethod;
  adminEmail: string;
  allowedLoginEmailDomains?: string[];
};

export type CreatedAccount = {
  name: string;
  loginId: string;
  displayName: string;
};

export type CreateAccountFailure =
  | 'work-email-required'
  | 'already-has-account'
  | 'email-not-verified'
  | 'under-review'
  | 'invalid'
  | 'name-taken'
  | 'unauthorized'
  | 'unavailable';

export type CreateAccountResult =
  | { ok: true; account: CreatedAccount }
  | { ok: false; reason: CreateAccountFailure; message: string };
