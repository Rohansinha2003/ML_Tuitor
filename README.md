# DeepNova

A learning studio for machine learning and AI: 29 lessons across eight modules, interactive labs, guided projects, and interview practice. Guests can learn without an account, and signing in syncs progress across devices.

## Run locally

Requirements: Node.js 22.12+ and npm.

```sh
npm install
cp .env.example .env                 # then add VITE_CLERK_PUBLISHABLE_KEY
cp server/.env.example server/.env   # then add CLERK_SECRET_KEY
npm run dev:server                   # API on http://localhost:5001
npm run dev                          # app on http://localhost:5173
```

If `MONGODB_URI` is empty, local development uses a temporary in-memory database that is erased on restart. Keep `VITE_API_BASE_URL` unset: Vite proxies `/api` to the local API, and Vercel serves it from the same origin.

## Commands

| Command | What it does |
| --- | --- |
| `npm run check:env` | Tests your environment against MongoDB and Clerk, and prints what to fix. Read-only. |
| `npm run build` | Typechecks everything, then builds the frontend, the server, and `api/index.js`. |
| `npm run lint` | Runs ESLint. |
| `npm run test:server` | Runs API, integration, and content tests. Integration tests use an in-memory database. |
| `npx tsx server/scripts/check-lessons.ts <python>` | Runs every lesson's code example and compares the output with what the lesson publishes. Needs NumPy, pandas, scikit-learn, and PyTorch. |

## Accounts (Clerk)

Sign-in, sign-up, password reset, email verification, Google and other social logins, and the profile page all come from [Clerk](https://clerk.com). The app's Clerk application is `app_3NkFnlFAk5sjCzYhp2bPzr9SsSu`.

1. Get development keys, either from Clerk Dashboard → **Configure → API keys**, or with the CLI:
   ```sh
   npx -y clerk@latest auth login
   npx -y clerk@latest link --app app_3NkFnlFAk5sjCzYhp2bPzr9SsSu
   npx -y clerk@latest env pull
   ```
2. Set `VITE_CLERK_PUBLISHABLE_KEY` (frontend) and `CLERK_SECRET_KEY` (API). The API also reads `.env.local`, which is where `env pull` may write.
3. Turn on the sign-in methods you want, such as Google, under **Configure → User & authentication** in the Clerk Dashboard.
4. Run `npm run check:env`.

Without a publishable key the app runs in guest mode, and the sign-in pages say accounts are not switched on.

**Accounts from before Clerk.** Each Clerk user is matched to a learner record in MongoDB. The first time someone signs in, the API links them to an existing record with the same *verified* email, so their progress, bookmarks, and notes carry over. To move existing accounts into Clerk ahead of time, so that people keep their current passwords:

```sh
npx tsx server/scripts/import-users-to-clerk.ts          # dry run
npx tsx server/scripts/import-users-to-clerk.ts --apply  # import
```

It uses the `MONGODB_URI` and `CLERK_SECRET_KEY` it is given, so run it with your production values to import into production. It skips accounts whose email was never verified, and it is safe to run again.

## Deploy to Vercel

Import the repository with the default settings. `npm run build` regenerates `api/index.js`, which serves `/api`. Set these in Project Settings → Environment Variables:

| Variable | Notes |
| --- | --- |
| `MONGODB_URI` | Required. In Atlas → Network Access, allow `0.0.0.0/0`, because Vercel has no fixed IP addresses. |
| `VITE_CLERK_PUBLISHABLE_KEY` | Required for accounts. Use the production instance's `pk_live_` key. It is public and built into the frontend. |
| `CLERK_SECRET_KEY` | Required for accounts. The production instance's `sk_live_` key. |
| `CLIENT_ORIGIN` | Your production URL, such as `https://ml-tuitor.vercel.app`, with no trailing slash. |

After deploying, open `/api/health`. It returns `200` with `database: "connected"` when healthy. Otherwise it returns `503` with a `databaseIssue` of `not-configured`, `authentication`, `network`, or `unknown`.

## How it fits together

- **Frontend:** React 19, TypeScript, Vite, and React Router in `src/`. Routes are lazy-loaded.
- **API:** Express 5 and Mongoose in `server/src/`. `server.ts` runs it locally, and `serverless.ts` is the Vercel entry, bundled to `api/index.js`.
- **Content:** Everything lives in `src/content/`, and the API imports the same files, so there is one source of truth. To add a lesson, add its draft and its entry in `lessonExtras.ts`, then add its slug to a module in `lessons.ts`. Numbering and next/previous follow the module order, and `content.test.ts` catches broken references.
- **Accounts:** Clerk runs sign-in in the browser. Every API request carries the Clerk session token, which `@clerk/express` verifies. In production it also checks that the token was issued for this site. The `authenticate` middleware maps the Clerk user to a MongoDB learner record.
- **Progress:** Guest progress stays in `localStorage` and moves into the account at sign-in. Existing account data wins any conflict.

Lesson code is copyable, not run by the app. Do not put secrets in frontend environment variables.
