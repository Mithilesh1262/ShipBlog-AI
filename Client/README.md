# ShipBlog client

React and Vite frontend for the ShipBlog API.

## Run locally

1. Start the backend from `Server` with `npm run server`.
2. Install client dependencies from `Client` with `npm install`.
3. Optionally copy `.env.example` to `.env` and set `VITE_API_URL`. The default `/api` URL is proxied to `http://127.0.0.1:3000` by Vite.
4. Start the client from `Client` with `npm run dev`.

The public site lists published stories and supports comments. Visit `/admin/login` to access the editor dashboard, manage stories and comments, and draft content with Gemini.

## Production build

Set `VITE_API_URL` to the deployed backend API base (for example, `https://api.example.com/api`), then run `npm run build`.

Never put backend credentials or private API keys in the client environment. Vite variables are included in browser code.

## Deploy on Render

- Create a Node web service from `Server`: build with `npm ci`, start with `npm start`, and set the health-check path to `/health/ready`.
- Set backend `NODE_ENV=production` and the other variables from `../Server/.env.example`. Set `CLIENT_URL` to the exact HTTPS origin of the static site. Leave `MONGODB_DNS_SERVERS` unset on Render unless its system DNS is failing.
- The root `render.yaml` configures the client static site build and rewrites deep links to `index.html`. Deploy it as a Render Blueprint, or add the same rewrite (`/*` to `/index.html`) when configuring the static site manually.
- Set the client `VITE_API_URL` to `https://<backend-service>.onrender.com/api`.
- Keep one backend instance while using the in-memory rate-limit store. Before scaling to multiple instances, configure a shared rate-limit store; per-instance limits do not coordinate.

Capacity depends on the Render plan and MongoDB Atlas tier. The server coalesces concurrent public-list reads and has indexes for blog/comment access, but run a load test against the deployed plan before promising a production SLA.
