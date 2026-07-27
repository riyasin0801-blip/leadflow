# Production Dockerfile for LeadFlow CRM Backend on Railway
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency manifests
COPY package*.json ./

# Force CommonJS type in package.json using Node JSON parser
RUN node -e 'const fs=require("fs"); const p=JSON.parse(fs.readFileSync("package.json")); p.type="commonjs"; fs.writeFileSync("package.json", JSON.stringify(p, null, 2));'

# Install dependencies
RUN npm ci

# Copy server source files and TS config
COPY . .

# Build TypeScript to Javascript (dist/)
RUN npx tsc
RUN node -e 'const fs=require("fs"); fs.writeFileSync("dist/package.json", JSON.stringify({type: "commonjs"}));'

# Production stage
FROM node:20-alpine AS runner

WORKDIR /app

# Install postgresql-client so pg_dump and pg_restore are available for backups
RUN apk add --no-cache postgresql-client

ENV NODE_ENV=production

# Copy dependency manifests and install production dependencies only
COPY package*.json ./

# Force CommonJS type in package.json using Node JSON parser
RUN node -e 'const fs=require("fs"); const p=JSON.parse(fs.readFileSync("package.json")); p.type="commonjs"; fs.writeFileSync("package.json", JSON.stringify(p, null, 2));'

RUN npm ci --only=production

# Copy built dist files and schema/cert assets from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/schema.sql ./dist/schema.sql
COPY --from=builder /app/supabase-ca-full.crt ./supabase-ca-full.crt

EXPOSE 5001

CMD ["node", "dist/index.js"]
