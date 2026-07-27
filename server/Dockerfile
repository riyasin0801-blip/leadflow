# Production Dockerfile for LeadFlow CRM Backend on Railway
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency manifests
COPY package*.json ./

# Force CommonJS — the root package.json may have "type":"module" from Vite/React
RUN sed -i 's/"type": "module"/"type": "commonjs"/' package.json || true

# Install dependencies
RUN npm ci

# Copy server source files and TS config
COPY . .

# Build TypeScript to Javascript (dist/)
RUN npx tsc

# Production stage
FROM node:20-alpine AS runner

WORKDIR /app

# Install postgresql-client so pg_dump and pg_restore are available for backups
RUN apk add --no-cache postgresql-client

ENV NODE_ENV=production

# Copy dependency manifests and install production dependencies only
COPY package*.json ./

# Force CommonJS — prevents "exports is not defined in ES module scope" crash
RUN sed -i 's/"type": "module"/"type": "commonjs"/' package.json || true

RUN npm ci --only=production

# Copy built dist files and schema/cert assets from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/schema.sql ./dist/schema.sql
COPY --from=builder /app/supabase-ca-full.crt ./supabase-ca-full.crt

EXPOSE 5001

CMD ["node", "dist/index.js"]
