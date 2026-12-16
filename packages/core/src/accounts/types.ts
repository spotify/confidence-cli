import type { Region } from '@spotify-confidence/shared-kernel';

export type NewAccount = {
  /** Shown as the workspace name; the backend derives the login ID from the admin email. */
  displayName: string;
  region: Region;
  /** Defaults to the signed-up user on the backend. */
  adminEmail?: string;
  /** The company's website, e.g. "acme.com". Helps Confidence learn the product. */
  companyWebsite?: string;
};

export type CreatedAccount = {
  name: string;
  loginId: string;
  displayName: string;
};

export type CreateAccountFailure =
  | 'work-email-required'
  | 'already-has-account'
  | 'under-review'
  | 'invalid'
  | 'unauthorized'
  | 'unavailable';

export type CreateAccountResult =
  | { ok: true; account: CreatedAccount }
  | { ok: false; reason: CreateAccountFailure; message: string };
