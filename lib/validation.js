const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const NAME_MIN = 2;
const NAME_MAX = 80;
const EMAIL_MAX = 254;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 200;

/**
 * Validate a registration payload on the server.
 * Returns { valid, fields, value } where fields maps field name -> message.
 */
export function validateRegistration(payload) {
  const input = payload && typeof payload === 'object' ? payload : {};
  const fields = {};

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) {
    fields.name = 'Please enter your full name.';
  } else if (name.length < NAME_MIN) {
    fields.name = `Name must be at least ${NAME_MIN} characters.`;
  } else if (name.length > NAME_MAX) {
    fields.name = `Name must be at most ${NAME_MAX} characters.`;
  }

  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!email) {
    fields.email = 'Please enter your email address.';
  } else if (email.length > EMAIL_MAX) {
    fields.email = `Email must be at most ${EMAIL_MAX} characters.`;
  } else if (!EMAIL_RE.test(email)) {
    fields.email = 'Please enter a valid email address.';
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (!password) {
    fields.password = 'Please choose a password.';
  } else if (password.length < PASSWORD_MIN) {
    fields.password = `Password must be at least ${PASSWORD_MIN} characters.`;
  } else if (password.length > PASSWORD_MAX) {
    fields.password = `Password must be at most ${PASSWORD_MAX} characters.`;
  } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    fields.password = 'Password must include both letters and numbers.';
  }

  const passwordConfirm = typeof input.passwordConfirm === 'string' ? input.passwordConfirm : '';
  if (!fields.password && passwordConfirm !== password) {
    fields.passwordConfirm = 'Passwords do not match.';
  }

  if (input.terms !== true) {
    fields.terms = 'Please accept the terms to create an account.';
  }

  return {
    valid: Object.keys(fields).length === 0,
    fields,
    value: { name, email, password },
  };
}

export const validationLimits = {
  NAME_MIN,
  NAME_MAX,
  EMAIL_MAX,
  PASSWORD_MIN,
  PASSWORD_MAX,
};
