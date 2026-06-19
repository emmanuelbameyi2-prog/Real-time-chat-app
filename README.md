# Real-Time Chat App — Deployment

This repository contains a Node.js + Express + Socket.IO real-time chat app.

Recommended quick deploy: Railway (https://railway.app)

Quick steps (GitHub + Railway web):

1. Push this repository to GitHub.
2. On Railway, create a new project and choose "Deploy from GitHub" and connect your repo.
3. Set the `PORT` environment variable if you need a custom port (Railway sets it automatically).
4. Deploy — Railway will run `npm install` and `npm start` (Procfile present).

Quick steps (Railway CLI):

```bash
# Install Railway CLI: https://docs.railway.app/cli
# login and init
railway login
railway init
railway up
```

Notes:
- This app uses SQLite (`chat.db`). Many hosts use ephemeral filesystems — consider switching to PostgreSQL for production and update `database.js` accordingly.
- To use PostgreSQL on Railway, add the PostgreSQL plugin in the Railway project, then set `DATABASE_URL` and modify `database.js` or use an ORM to connect.

If you want, I can:
- Add a `Dockerfile` for container deployment.
- Replace SQLite with PostgreSQL and add migrations.
- Configure a custom domain via Railway and set HTTPS.
