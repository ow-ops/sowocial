import { MastoHttpError, type MastoHttpErrorDetails } from 'masto';

export type PendingAccount = { instance: string; token: string; clientId: string; clientSecret: string };

export type SignUpParams = {
  username: string;
  email: string;
  password: string;
  reason?: string;
  dateOfBirth?: string;
};

type SignUpField = 'username' | 'email' | 'password' | 'reason' | 'dateOfBirth' | 'agreement';
export type SignUpOutcome = 'ready' | 'pending' | 'confirm';
export type FieldError = { error: string; description: string };
export type FieldErrors = Partial<Record<SignUpField, FieldError>>;

type Registrations = {
  approvalRequired: boolean;
  reasonRequired?: boolean | null;
  minAge?: number | null;
};

export function signUpFields({ approvalRequired, reasonRequired, minAge }: Registrations) {
  return { reason: approvalRequired, reasonRequired: approvalRequired && !!reasonRequired, birthDate: !!minAge };
}

export const signUpOutcome = (approvalRequired: boolean, active: boolean): SignUpOutcome =>
  active ? 'ready' : approvalRequired ? 'pending' : 'confirm';

// Mastodon 5.0's AccountState, on the account returned with allow_nonfunctional.
export type AccountState = { functional: boolean; confirmed: boolean; approved: boolean; error: string | null; error_code: string | null };

// Waiting on the email or on a moderator; 'approval' is a confirmed email still waiting on a moderator.
export type WaitingOutcome = 'confirm' | 'pending' | 'approval';

// A new account that the server does not let in yet, and what it waits on.
export type WaitingSignUp = { account: PendingAccount; outcome: WaitingOutcome };

export function waitingOutcome(state: AccountState): WaitingOutcome {
  if (state.error_code !== 'pending_confirmation' && state.error_code !== 'pending_approval') {
    throw new Error(state.error ?? '');
  }
  if (state.approved) return 'confirm';
  return state.confirmed ? 'approval' : 'pending';
}

const FIELD_KEYS: Record<string, SignUpField> = {
  username: 'username',
  email: 'email',
  password: 'password',
  reason: 'reason',
  agreement: 'agreement',
  dateOfBirth: 'dateOfBirth',
  date_of_birth: 'dateOfBirth',
};

export function fieldErrors(details: MastoHttpErrorDetails | undefined) {
  const errors: FieldErrors = {};
  for (const [key, list] of Object.entries(details ?? {})) {
    const field = FIELD_KEYS[key];
    if (field && list[0]) errors[field] = list[0];
  }
  return errors;
}

// A server without POST /api/v1/accounts answers 404 (or 403/405 when it refuses apps).
export const needsWebSignUp = (error: unknown) =>
  error instanceof MastoHttpError && [403, 404, 405].includes(error.statusCode);

const isGoToSocial = (sourceUrl?: string | null) => !!sourceUrl?.includes('gotosocial');

export const webSignUpUrl = (instance: string, sourceUrl?: string | null) =>
  `${instance}${isGoToSocial(sourceUrl) ? '/signup' : '/auth/sign_up'}`;

// GoToSocial has no POST /api/v1/emails/confirmations.
export const canResendConfirmation = (sourceUrl?: string | null) => !isGoToSocial(sourceUrl);

const pad = (n: number) => String(n).padStart(2, '0');

export const toIsoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

type SignUpForm = { username: string; email: string; password: string; reason: string; birthDate: Date | null };

export const signUpParams = (form: SignUpForm, fields: ReturnType<typeof signUpFields>): SignUpParams => ({
  username: form.username.trim(),
  email: form.email.trim(),
  password: form.password,
  reason: fields.reason ? form.reason.trim() : undefined,
  dateOfBirth: fields.birthDate && form.birthDate ? toIsoDate(form.birthDate) : undefined,
});

export function isOldEnough(birth: Date, minAge: number, now = new Date()) {
  const cutoff = new Date(birth.getFullYear() + minAge, birth.getMonth(), birth.getDate());
  return cutoff <= now;
}
