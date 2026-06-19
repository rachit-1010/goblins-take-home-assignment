# Single image for BOTH the API and the worker — they share the same codebase;
# the start command (set per Coolify app) selects which one runs:
#   API    -> pnpm deploy:api     (runs migrations, then serves)
#   worker -> pnpm deploy:worker
#
# Runs the TypeScript directly via tsx (same as dev) — no separate build step.
# Secrets/config come from the container environment (Coolify), so no .env is
# baked in; the start scripts use --env-file-if-exists and fall back to env vars.
FROM node:22-slim
WORKDIR /app

RUN corepack enable

# Install dependencies (the .dockerignore keeps node_modules/.env out).
COPY . .
RUN pnpm install --frozen-lockfile

ENV NODE_ENV=production
EXPOSE 3000

CMD ["pnpm", "deploy:api"]
