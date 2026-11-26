# ShipBlog

ShipBlog is a multi-author blogging application. Writers can register, create stories, and send them to an administrator for review. Only approved stories appear publicly.

Use the steps below to configure the services, start the backend, and then launch the React client.

## What you need

- Node.js `>=22.12.0 <23` and npm
- Git, if you plan to clone or upload the project
- A MongoDB database. MongoDB Atlas is the simplest option. Story deletion uses a transaction, so a local MongoDB installation must be configured as a replica set.
- ImageKit credentials for cover images
- A Gemini API key for AI-assisted drafts

The backend checks for the MongoDB, JWT, admin, ImageKit, and Gemini settings during startup. Configure all required values even if you are not using image uploads or AI drafts yet.

## 1. Prepare the required services

1. Install the supported Node.js version from [nodejs.org](https://nodejs.org/en/download/).
2. Create a MongoDB database through [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register), or use a local replica-set database. Keep the connection string for the server configuration.
3. Create an [ImageKit](https://imagekit.io/) account and note its public key, private key, and URL endpoint.
4. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).

## 2. Configure and start the backend

From the project directory, create the server environment file if it does not exist:

```powershell
Set-Location .\Server
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Open `Server/.env` and replace the example values with your own:

| Variable | Required | What it configures |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Token-signing secret; use a random value of at least 32 bytes |
| `ADMIN_EMAIL` | Yes | Administrator sign-in email |
| `ADMIN_PASSWORD` | Yes | Administrator sign-in password |
| `IMAGEKIT_PUBLIC_KEY` | Yes | ImageKit public key |
| `IMAGEKIT_PRIVATE_KEY` | Yes | ImageKit private key |
| `IMAGEKIT_URL_ENDPOINT` | Yes | ImageKit URL endpoint |
| `GEMINI_API_KEY` | Yes | Gemini API key |
| `NODE_ENV` | No | Use `development` locally and `production` when deployed |
| `CLIENT_URL` | Production | Client origin only (no path or trailing slash), such as `https://shipblog.example.com` |
| `PORT` | No | Backend port; defaults to `3000` |
| `MONGODB_DB_NAME` | No | Database name; defaults to `shipblog` |
| `MONGODB_MAX_POOL_SIZE` | No | Maximum MongoDB connection pool size; defaults to `100` |
| `MONGODB_DNS_SERVERS` | No | Optional DNS override; normally leave unset on Render |
| `GEMINI_MODEL` | No | Preferred Gemini model; see `Server/.env.example` |
| `GEMINI_FALLBACK_MODEL` | No | Backup Gemini model |

### Backend — Terminal 1

1. Open a terminal at the project directory.
2. Move into `Server` and install its dependencies.
3. Start the server.

```powershell
Set-Location .\Server
npm install
npm run server
```

The development server normally listens at `http://localhost:3000`. Check `http://localhost:3000/health/ready`; continue when it reports that the service is ready.

## 3. Start the React client

### Client — Terminal 2

Keep the backend running while you use the client.

1. Open a second terminal at the project directory and move into `Client`.
2. On the first run only, install the client dependencies with `npm install`.
3. Start the client with `npm run dev`.

```powershell
Set-Location .\Client
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm install
npm run dev
```

If client dependencies are already installed, you can skip `npm install` and run only `npm run dev`. Open the Vite address printed in the terminal, usually `http://localhost:5173`. The default client API address (`VITE_API_URL=/api`) is proxied to the local backend.

If you use a different client origin or port, update `CLIENT_URL` in the server environment file to match. Do not put backend secrets in the client environment: values prefixed with `VITE_` are included in browser code.

## 4. Sign in and publish stories

- Writers create an account at `/signup` and sign in at `/login`.
- Writers can save stories as private drafts or submit them to an administrator for review. A submitted story remains private until approved.
- Writers can track, edit, or delete their own stories. Editing an approved story sends it through review again.
- The administrator signs in at `/admin/login` with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` values from `Server/.env`. Public registration only creates writer accounts; there is no public administrator signup.
- Readers can browse published stories and leave comments. Comments appear publicly after administrator approval.

## Useful development commands

Run backend tests:

```powershell
Set-Location .\Server
npm test
```

Run the backend without nodemon:

```powershell
Set-Location .\Server
npm start
```

Check and build the client:

```powershell
Set-Location .\Client
npm run lint
npm run build
```

Preview the production client build:

```powershell
Set-Location .\Client
npm run preview
```

The built client is written to `Client/dist`.

## API route overview

The API prefix is `/api`.

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/health/live` | Check whether the backend process is running |
| `GET` | `/health/ready` | Check whether the backend can use its database |
| `GET` | `/api/blog/all` | List published stories; accepts `page`, `limit`, `category`, and `search` |
| `GET` | `/api/blog/:blogId` | Fetch one published story |
| `POST` | `/api/blog/comments` | Fetch approved comments; send `blogId` and optional pagination values |
| `POST` | `/api/blog/add-comment` | Add a reader comment for moderation |
| `POST` | `/api/auth/signup` | Register a writer |
| `POST` | `/api/auth/login` | Sign in as a writer |
| `GET` | `/api/blog/mine` | List the signed-in writer's stories |
| `GET` | `/api/blog/mine/:blogId` | Fetch one of the signed-in writer's stories |
| `PUT` | `/api/blog/:blogId` | Update one of the signed-in writer's stories |
| `POST` | `/api/admin/login` | Sign in as the configured administrator |
| `GET` | `/api/admin/dashboard` | Fetch administrator dashboard data; admin token required |
| `GET` | `/api/admin/blogs` | List stories for administrator review; admin token required |
| `GET` | `/api/admin/comments` | List comments and moderation counts; admin token required |
| `POST` | `/api/blog/add` | Create a story; bearer token required |
| `POST` | `/api/blog/toggle-publish` | Publish or unpublish a story; admin token required |
| `POST` | `/api/blog/delete` | Delete a story and its comments; admin or writer token required (writers may delete only their own) |
| `POST` | `/api/blog/generate` | Generate a draft with Gemini; bearer token required |
| `POST` | `/api/admin/approve-comment` | Approve a reader comment; admin token required |
| `POST` | `/api/admin/delete-comment` | Remove a reader comment; admin token required |
| `POST` | `/api/admin/review-blog` | Approve and publish, or reject, a writer submission; admin token required |

Protected requests use `Authorization: Bearer <token>`. Image uploads are limited to 5 MB. New reader comments require administrator approval before public display.

## Upload the project to GitHub safely

These steps are for the first upload:

1. On [GitHub](https://github.com), create a new empty repository. Leave the options to create a README, `.gitignore`, or license unchecked because this project already contains those files.
2. In PowerShell, move to the project directory and initialize Git:

   ```powershell
   git init -b main
   ```

3. Confirm that the real backend environment file is ignored. This command prints the ignore rule, not the file contents:

   ```powershell
   git check-ignore -v Server/.env
   ```

4. Stage the project and review the filenames before committing:

   ```powershell
   git add README.md .gitignore render.yaml Client Server
   git status --short
   git diff --cached --name-only
   ```

   The staged list may include `.env.example` templates. It must not include `Server/.env`, `Client/.env`, or any other real environment file. If it does, stop before committing or pushing.

5. Connect the new repository and push the initial version:

   ```powershell
   git commit -m "Initial ShipBlog application"
   git remote add origin https://github.com/OWNER/REPOSITORY.git
   git push -u origin main
   ```

   Replace the URL with your repository's HTTPS URL. Authenticate through GitHub in your browser or Git Credential Manager; do not place a password or access token in the URL or project files.

The root `.gitignore` and the client/server ignore files exclude real `.env` files, dependencies, and build output. The example environment files contain placeholders and are intended to be shared. Never add real credentials to an example file.

If a real secret was already pushed, rotate it with its provider immediately. Removing it from the latest version does not erase it from Git history.

## Optional: deploy on Render

1. Create a Render Web Service for the backend with `Server` as its root directory. Use `npm ci` as the build command, `npm start` as the start command, and `/health/ready` as its health-check path.
2. Add the values from `Server/.env.example` to the backend's Render environment settings. Set `NODE_ENV=production` and `CLIENT_URL` to the deployed client's HTTPS origin. Keep MongoDB, ImageKit, and Gemini secrets on the backend only.
3. Deploy the client with the root `render.yaml` Blueprint. Set `VITE_API_URL` to `https://<backend-service>.onrender.com/api`. The Blueprint includes a rewrite so client-side routes load after refresh.
4. For a manually configured static site, use `Client` as the root directory, build with `npm ci && npm run build`, publish `dist`, set `VITE_API_URL`, and route `/*` to `/index.html`.
5. Leave `MONGODB_DNS_SERVERS` unset unless Render's default DNS resolution is failing.

The default rate limiter stores counters in each backend process's memory. Use one backend instance unless you configure shared storage. Actual capacity depends on the Render plan and MongoDB tier; local test results do not guarantee a production traffic limit.

## Troubleshooting

- **The backend reports missing environment variables:** Check that `Server/.env` exists, contains all required values, and the terminal is in `Server`.
- **MongoDB will not connect:** Check the connection string, database-user credentials, and Atlas network access rules. A local MongoDB server must run as a replica set for story deletion transactions.
- **The browser cannot reach the backend:** Confirm the backend is ready and `CLIENT_URL` matches the browser origin. Deployed client origins must use HTTPS.
- **The backend port is occupied:** Stop the process using that port or choose another `PORT`; avoid starting another server on the same port.
- **AI draft generation fails:** Confirm `GEMINI_API_KEY` and the model settings. The provider may also be rate-limited or temporarily unavailable.
- **Cover upload fails:** Check the ImageKit keys and endpoint. Accepted formats are JPEG, PNG, WebP, and GIF, up to 5 MB.
- **A deployed story or admin URL returns 404 after refresh:** Confirm that the static site rewrites `/*` to `/index.html`.
