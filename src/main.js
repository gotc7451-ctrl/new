const form = document.getElementById('register-form');
const successPanel = document.getElementById('success');
const alertBox = document.getElementById('form-alert');
const submitButton = document.getElementById('submit-button');
const submitLabel = submitButton.querySelector('.submit-label');
const spinner = submitButton.querySelector('.spinner');
const meter = document.getElementById('password-meter');
const meterLabel = document.getElementById('meter-label');

const fields = {
  name: document.getElementById('name'),
  email: document.getElementById('email'),
  password: document.getElementById('password'),
  passwordConfirm: document.getElementById('passwordConfirm'),
  terms: document.getElementById('terms'),
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function setFieldError(name, message) {
  const input = fields[name];
  const errorEl = document.getElementById(`${name}-error`);
  if (!input || !errorEl) return;
  if (message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    input.setAttribute('aria-invalid', 'true');
  } else {
    errorEl.textContent = '';
    errorEl.hidden = true;
    input.removeAttribute('aria-invalid');
  }
}

function validateField(name) {
  const value = fields[name].type === 'checkbox' ? fields[name].checked : fields[name].value;

  if (name === 'name') {
    const trimmed = String(value).trim();
    if (!trimmed) return setFieldError(name, 'Please enter your full name.'), false;
    if (trimmed.length < 2) return setFieldError(name, 'Name must be at least 2 characters.'), false;
    if (trimmed.length > 80) return setFieldError(name, 'Name must be at most 80 characters.'), false;
  }

  if (name === 'email') {
    const trimmed = String(value).trim();
    if (!trimmed) return setFieldError(name, 'Please enter your email address.'), false;
    if (!EMAIL_RE.test(trimmed)) {
      return setFieldError(name, 'Please enter a valid email address.'), false;
    }
  }

  if (name === 'password') {
    if (!value) return setFieldError(name, 'Please choose a password.'), false;
    if (value.length < 8) return setFieldError(name, 'Password must be at least 8 characters.'), false;
    if (value.length > 200) return setFieldError(name, 'Password must be at most 200 characters.'), false;
    if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
      return setFieldError(name, 'Password must include both letters and numbers.'), false;
    }
  }

  if (name === 'passwordConfirm') {
    if (value !== fields.password.value) {
      return setFieldError(name, 'Passwords do not match.'), false;
    }
  }

  if (name === 'terms') {
    if (!value) return setFieldError(name, 'Please accept the terms to create an account.'), false;
  }

  setFieldError(name, '');
  return true;
}

function validateAll() {
  const results = Object.keys(fields).map((name) => validateField(name));
  if (fields.passwordConfirm.value && fields.passwordConfirm.value !== fields.password.value) {
    setFieldError('passwordConfirm', 'Passwords do not match.');
  }
  return results.every(Boolean);
}

function scorePassword(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (classes >= 2) score += 1;
  if (classes >= 3 && password.length >= 10) score += 1;
  if (password.length < 8) score = Math.min(score, 1);
  return Math.min(score, 4);
}

const strengthWords = ['', 'Weak', 'Fair', 'Good', 'Strong'];

function updateMeter() {
  const password = fields.password.value;
  const score = scorePassword(password);
  meter.dataset.score = String(score);
  meterLabel.textContent = password
    ? `${strengthWords[score]} — ${score >= 3 ? 'nice and sturdy' : 'add length and variety for a stronger password'}`
    : 'Use 8+ characters with letters and numbers';
}

// Live validation on blur, then on input once a field has been touched.
for (const name of Object.keys(fields)) {
  const input = fields[name];
  input.addEventListener('blur', () => {
    if (input.value || input.type === 'checkbox' || input.dataset.touched === 'true') {
      input.dataset.touched = 'true';
      validateField(name);
    }
  });
  input.addEventListener('input', () => {
    if (input.dataset.touched === 'true') validateField(name);
    if (name === 'password') {
      updateMeter();
      if (fields.passwordConfirm.dataset.touched === 'true' && fields.passwordConfirm.value) {
        validateField('passwordConfirm');
      }
    }
    if (name === 'passwordConfirm') validateField(name);
    setAlert('');
  });
}

function setAlert(message) {
  if (!message) {
    alertBox.hidden = true;
    alertBox.textContent = '';
    return;
  }
  alertBox.textContent = message;
  alertBox.hidden = false;
}

function wireToggle(buttonId, inputName) {
  const button = document.getElementById(buttonId);
  const input = fields[inputName];
  button.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    input.focus({ preventScroll: true });
  });
}

wireToggle('toggle-password', 'password');
wireToggle('toggle-password-confirm', 'passwordConfirm');

function setSubmitting(isSubmitting) {
  submitButton.disabled = isSubmitting;
  spinner.hidden = !isSubmitting;
  submitLabel.textContent = isSubmitting ? 'Creating account…' : 'Create account';
  form.setAttribute('aria-busy', String(isSubmitting));
}

function showSuccess(user) {
  form.hidden = true;
  successPanel.hidden = false;

  const title = document.getElementById('success-title');
  const emailEl = document.getElementById('success-email');
  const summary = document.getElementById('summary');

  title.textContent = `Welcome aboard, ${user.name.split(' ')[0]}!`;
  emailEl.textContent = user.email;

  const created = new Date(user.createdAt);
  const rows = [
    ['Name', user.name],
    ['Email', user.email],
    [
      'Account created',
      created.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    ],
  ];

  summary.innerHTML = '';
  for (const [label, value] of rows) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    row.append(dt, dd);
    summary.append(row);
  }

  successPanel.querySelector('.success-text').hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  setAlert('');

  for (const name of Object.keys(fields)) fields[name].dataset.touched = 'true';

  if (!validateAll()) {
    setAlert('Please fix the highlighted fields.');
    const firstInvalid = form.querySelector('[aria-invalid="true"]');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  setSubmitting(true);
  try {
    const response = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fields.name.value.trim(),
        email: fields.email.value.trim(),
        password: fields.password.value,
        passwordConfirm: fields.passwordConfirm.value,
        terms: fields.terms.checked,
      }),
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (response.ok && payload && payload.ok) {
      showSuccess(payload.user);
      return;
    }

    if (payload && payload.fields) {
      for (const [field, message] of Object.entries(payload.fields)) {
        setFieldError(field, message);
      }
      setAlert(payload.error || 'Please fix the highlighted fields.');
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    setAlert((payload && payload.error) || 'Something went wrong. Please try again.');
  } catch {
    setAlert('Could not reach the server. Check your connection and try again.');
  } finally {
    setSubmitting(false);
  }
});

document.getElementById('register-another').addEventListener('click', () => {
  form.reset();
  for (const name of Object.keys(fields)) {
    delete fields[name].dataset.touched;
    setFieldError(name, '');
  }
  updateMeter();
  setAlert('');
  successPanel.hidden = true;
  form.hidden = false;
  fields.name.focus();
});

updateMeter();
