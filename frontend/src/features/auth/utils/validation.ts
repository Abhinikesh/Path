export const MIN_PASSWORD_LENGTH = 8;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) {
    return 'Email address is required.';
  }
  if (!EMAIL_RE.test(value)) {
    return 'Enter a valid email address.';
  }
  return undefined;
}

export function validateSignInPassword(raw: string): string | undefined {
  if (!raw) {
    return 'Password is required.';
  }
  return undefined;
}

export function validateNewPassword(raw: string): string | undefined {
  if (!raw) {
    return 'Password is required.';
  }
  if (raw.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return undefined;
}

export function validateFullName(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) {
    return 'Full name is required.';
  }
  if (value.length < 2) {
    return 'Enter your full name.';
  }
  return undefined;
}
