# The build context is the repository root, because the pnpm lock file is there:
#   docker build -f backend/Dockerfile .

FROM node:22-alpine AS base
RUN npm install --global pnpm@12.3.4
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/

# Compiles `backend/src` to `backend/dist`. This includes the knexfile and the migrations.
FROM base AS build
RUN pnpm install --frozen-lockfile --filter backend...
COPY tsconfig.base.json ./
COPY backend/ backend/
RUN pnpm --filter backend run build

# The runtime image has the compiled files and the production dependencies only.
# The `migrate` service and the `backend` service use this one image.
FROM base AS runtime
ENV NODE_ENV=production
RUN pnpm install --frozen-lockfile --prod --filter backend...
COPY --from=build /app/backend/dist backend/dist
WORKDIR /app/backend
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
