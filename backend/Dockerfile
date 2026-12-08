# CHALLENGE ME API — production image
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY migrations ./migrations
COPY public ./public
# Non-root runtime user.
RUN addgroup -S app && adduser -S app -G app && mkdir -p /app/.data && chown -R app:app /app
USER app
EXPOSE 3000
CMD ["node", "dist/server.js"]
