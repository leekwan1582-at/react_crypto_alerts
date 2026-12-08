# Multi-stage Node 22 Alpine build for Meranti Bed Management Agent
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY data ./data
COPY tools ./tools
COPY examples ./examples
COPY public ./public

EXPOSE 6789
CMD ["node", "dist/server.js"]
