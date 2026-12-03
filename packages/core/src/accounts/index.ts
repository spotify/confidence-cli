export { createAccount, isLoginIdAvailable } from './client.js';
export { describeAccountFailure, DISPLAY_NAME_RULES, isValidDisplayName } from './messages.js';
export { isValidLoginId, suggestLoginIds, LOGIN_ID_RULES } from './login-id.js';
export type {
  CreateAccountFailure,
  CreateAccountResult,
  CreatedAccount,
  LoginMethod,
  NewAccount,
} from './types.js';
