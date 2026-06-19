# Build the SPA, then serve the static output with nginx.
# VITE_API_BASE is baked in at build time (Vite inlines env vars), so set it as a
# build arg in Coolify: VITE_API_BASE=https://api.goblins.rachitshah.dev
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_BASE=""
ENV VITE_API_BASE=$VITE_API_BASE
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
