export { createAccount, isLoginIdAvailable } from './client.js';
export { isValidLoginId, suggestLoginIds, LOGIN_ID_RULES } from './login-id.js';
export type {
  CreateAccountFailure,
  CreateAccountResult,
  CreatedAccount,
  LoginMethod,
  NewAccount,
} from './types.js';
