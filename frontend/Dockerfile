# The build context is the repository root, because the pnpm lock file is there:
#   docker build -f frontend/Dockerfile .

# Builds the static files with Vite.
FROM node:22-alpine AS build
RUN npm install --global pnpm@12.3.4
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN pnpm install --frozen-lockfile --filter frontend...
COPY frontend/ frontend/
RUN pnpm --filter frontend run build

# nginx serves the built files and sends `/api` to the backend.
FROM nginx:1.27-alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
