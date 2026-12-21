# Registration page

A single-page registration experience with a validating API.

## Features

- Registration form: full name, email, password, password confirmation, terms acceptance
- Inline client-side validation with an accessible error/success flow and a password strength meter
- `POST /api/register` validates input on the server, normalizes emails, rejects duplicates (409)
- Passwords hashed with `scrypt` and a per-user random salt; plaintext passwords are never stored or returned
- Lightweight rate limiting on the registration endpoint
- Success screen summarizing the created account

## Run locally

```bash
npm install
npm run build   # builds the client into dist/
npm start       # serves the built client + API on 0.0.0.0:${PORT:-3000}
npm test        # API test suite (node --test)
```

## API

| Method | Path           | Description                                                   |
| ------ | -------------- | ------------------------------------------------------------- |
| GET    | `/api/health`  | Service health check                                          |
| POST   | `/api/register`| Create an account. Body: `{ name, email, password, passwordConfirm, terms }` |

Responses:

- `201` `{ ok: true, user: { id, name, email, createdAt } }`
- `400` `{ ok: false, error, fields: { <field>: message } }`
- `409` duplicate email
- `429` too many attempts

## Storage note

Accounts are stored in a JSON file (`data/users.json` by default, override with `DATA_FILE`). On hosting plans without a persistent disk this file is ephemeral and resets on redeploy/restart — swap `lib/store.js` for a database for durable accounts.
