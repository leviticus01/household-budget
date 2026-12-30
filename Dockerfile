# Builds the app. The result is plain JavaScript, so this runs on the computer's own processor even
# when the image is for another one.
FROM --platform=$BUILDPLATFORM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# Installs what the app needs to run. Some of it is compiled, so it must match the image's processor.
# better-sqlite3 comes ready compiled. Without --ignore-scripts, npm ci misses that, tries to compile it
# and fails.
FROM node:26-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:26-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data BACKUP_DIR=/backups PORT=3080 \
	NPM_CONFIG_UPDATE_NOTIFIER=false
COPY package.json ./
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/build ./build
# Applied when the app starts
COPY drizzle ./drizzle
# The user: and backup commands, and the code they share with the app
COPY scripts ./scripts
COPY src/lib/domain ./src/lib/domain
COPY src/lib/server ./src/lib/server
# install.sh and update.sh copy these to the server
COPY deploy ./deploy
USER node
EXPOSE 3080
CMD ["node", "build"]
