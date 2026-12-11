# Sweety

Sweety is a blood glucose tracker for the Kenpath Junior Full Stack Developer assignment. A patient can record up to four readings per day. The dashboard shows the selected day, the month through that day, and the full previous month.

## Readings and reports

Create an account with a name, email address, and password. Log in to add, edit, or delete your readings.

Each reading has a date, a slot, and a whole-number glucose value from 40 to 600 mg/dl. The app accepts one reading per slot per day. It rejects future dates.

| Slot | Order |
| --- | ---: |
| Morning (fasting) | 1 |
| After breakfast | 2 |
| After lunch | 3 |
| After dinner | 4 |

| Report | Dates included |
| --- | --- |
| Daily | The selected date |
| Month-to-date | The first day of the selected month through the selected date |
| Monthly | The full calendar month before the selected date's month |

Each report shows the count, highest value, lowest value, and average to one decimal place. The daily report also lists the saved slots and values. An empty report shows a count of zero and a message.

## Architecture

Sweety is a modular monolith. In a release, one Express process serves the React build and the API. The server modules use one PostgreSQL database.

| Server module | Responsibility |
| --- | --- |
| [Accounts](server/modules/accounts/index.js) | Register patients, verify passwords, and manage sessions. This module owns the patient and session tables. |
| [Readings](server/modules/readings/index.js) | Validate and store readings. Supply the patient totals and daily readings that reports use. |
| [Reports](server/modules/reports/index.js) | Define the report periods. Use the readings module to get the data for each period. |
| [Reminders](server/modules/reminders/index.js) | Run the daily BullMQ job when Redis is available. |

[The Express application](server/app.js) connects the modules and applies the session check to private routes. Each module exposes its operations in `index.js`.

The readings module locks the patient row when it changes a reading. Reports use one query from the readings module for all three periods. This gives each response one consistent view of the data.

React keeps the account form, reading form, and report card in feature folders. The dashboard connects the reading form and reports.

```mermaid
flowchart LR
    React["React client"] --> Express["Express application"]
    subgraph Sweety["Sweety server"]
        Express --> Accounts
        Express --> Readings
        Express --> Reports
        Reports -->|"Reading summary"| Readings
        Readings -->|"Patient row lock"| Accounts
    end
    Accounts --> PostgreSQL
    Readings --> PostgreSQL
```

## Install

Use Node.js 22.14 or later, npm, and a running PostgreSQL server.

```sh
npm ci
```

## Set up the database

Open `psql` with a PostgreSQL administrator account. Create the application role and two databases.

```sql
CREATE ROLE sweety LOGIN;
\password sweety
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

Copy `.env.example` to `.env`. Set the passwords in the two database URLs. If a password contains URL characters, percent-encode those characters in the URL.

Use the command below to generate a value for `SESSION_SECRET`. Keep the value private.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Apply the migrations. Set `DEMO_PASSWORD` before you run the seed command.

```sh
npm run db:migrate
npm run db:seed
```

The seed command creates an Avery Patel demo account. It adds sample readings for today, the current month, and the previous month. Run it again to fill any free sample slots. Log in with the values of `DEMO_EMAIL` and `DEMO_PASSWORD`.

## Run the server and the client

Run the API in the first terminal.

```sh
npm run dev:server
```

Run the client in the second terminal.

```sh
npm run dev:client
```

Open the URL from Vite. The default URL is `http://localhost:5173`. Vite sends API requests to the Express port in `.env`.

To run the production build locally over HTTP, leave `NODE_ENV` unset. Open `http://localhost:3000` if you use the default port.

```sh
npm run build
npm start
```

### Run with Docker Compose

Run PostgreSQL, Redis (with `noeviction` persistence for BullMQ), migrations, and the Express server in Docker:

```sh
docker compose up -d --build
```

Seed the demo account explicitly when needed:

```sh
docker compose exec app node server/seed.js
```

Open `http://localhost:3000`.

## Run the tests

Set `TEST_DATABASE_URL` to the test database. The test role must have permission to create a schema in this database.

```sh
npm test
```

The tests cover bcrypt storage, login, account isolation, reading validation, concurrent additions, report dates, and empty results. The API test creates a temporary schema and removes it after the run. If `TEST_DATABASE_URL` is empty, npm runs only the unit tests.

## Redis bonuses

Start Redis 7 or later. Set `REDIS_URL` in `.env`. Apply the database migrations before you start the server.

| Feature | Behavior |
| --- | --- |
| Report cache | Redis keeps report data by patient, reading revision, and report date. When a reading changes, the transaction advances the revision. Old entries expire after five minutes. |
| Daily reminder | BullMQ runs at 00:05 in `APP_TIME_ZONE`. It logs the patient ID and reading count for the previous day if the count is less than four. |

The server uses PostgreSQL for reports during a Redis outage. The reminder writes to the server log.

For the bonus tests, set `TEST_REDIS_URL` and `TEST_DATABASE_URL`. Then run `npm test`.

## Deploy

Use a Node.js web service and a persistent PostgreSQL database. Set `DATABASE_URL`, `SESSION_SECRET`, and `PORT` in the host settings. See [.env.example](.env.example) for the configuration variables.

Run `npm ci` and `npm run build` during the build. Apply `npm run db:migrate` before the release starts. Start the server with `npm start`.

Serve the client and API at the same HTTPS address. Set `NODE_ENV=production` for secure session cookies. Set `TRUST_PROXY_HOPS` to match the number of trusted proxies if the host terminates HTTPS.

## Screenshots

- [Login form](screenshots/01-login.png)
- [Reading form and three reports](screenshots/02-dashboard.png)
- [Duplicate slot message](screenshots/03-slot-validation.png)
- [Daily report with no readings](screenshots/04-empty-day.png)

## Local documentation

The Git-ignored `docs/` folder holds the project requirements, agent instructions, change history, deployment plan, audits, and design notes. Use this README to set up and run Sweety from a fresh clone.

For local agent work, open `docs/AGENTS.md` when the folder is available. Project skills live in `docs/.agents/skills/`.

## Check the agent setup

Use Node.js from the repository root. The check uses the Node.js standard library.

```sh
node scripts/check-setup.mjs
```

The check verifies the README links. It also checks local documents and skill declarations when they are available. A failure gives the affected file and a nonzero exit code.

## Notes

- The assignment specifies PostgreSQL. Use it for the application database.
- The demo uses one calendar time zone, `Asia/Kolkata`. The server uses this zone to determine today's date.
- The deployment plan uses one HTTPS origin and a PostgreSQL session store. The hosting provider is an open choice.
- The daily limit message takes priority when a patient adds or moves a reading to a full day. Other slot conflicts show the duplicate slot message.
- A password must have at least 8 characters. The bcrypt input limit is 72 UTF-8 bytes.
- The browser keeps the session cookie for seven days. PostgreSQL stores the session data. Keep the same `SESSION_SECRET` across restarts.
- With more time, add a time zone preference for each patient and React tests for form errors.
