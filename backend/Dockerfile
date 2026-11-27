# syntax=docker/dockerfile:1
# ---- Compilación ----
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
# prisma.config.ts exige DATABASE_URL al cargarse; para generar el cliente basta un valor de relleno.
RUN DATABASE_URL="mysql://x:x@localhost:3306/x" npx prisma generate \
 && npm run build

# ---- Ejecución: imagen mínima, sin herramientas de desarrollo y sin root ----
FROM node:22-bookworm-slim AS run
ENV NODE_ENV=production PORT=3000 UPLOADS_DIR=/app/uploads
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /app/uploads && chown node:node /app/uploads
COPY --chown=node:node package.json package-lock.json ./
# Solo dependencias de producción. `prisma` (la CLI) es una dependencia «peer» opcional de @prisma/client y npm
# la instala aunque se pida omitirlas; se borra junto con lo que arrastra (typescript, effect, deepmerge-ts y
# los paquetes de motores de la CLI: los hallazgos de `npm audit` viven ahí y el servidor no los usa).
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --omit=peer && npm cache clean --force \
 && rm -rf node_modules/prisma node_modules/typescript node_modules/effect node_modules/deepmerge-ts \
           node_modules/@prisma/config node_modules/@prisma/engines node_modules/@prisma/fetch-engine \
           node_modules/@prisma/get-platform node_modules/@prisma/debug
# El cliente de Prisma ya generado (incluye el motor de consultas) se copia de la etapa de compilación.
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=node:node /app/dist ./dist
# Comprobación de la imagen: el cliente debe cargar y arrancar sin la CLI. Si alguien rompe esto, falla la construcción.
RUN node -e "const { PrismaClient } = require('@prisma/client'); new PrismaClient(); console.log('Cliente de Prisma OK sin la CLI')"
RUN chown -R node:node /app/node_modules
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD curl -fsS http://127.0.0.1:3000/api/salud || exit 1
CMD ["node", "dist/src/main.js"]
