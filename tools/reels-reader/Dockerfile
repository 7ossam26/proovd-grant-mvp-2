FROM node:22-alpine
RUN apk add --no-cache chromium && mkdir -p /reader
WORKDIR /reader
RUN npm install --no-save --ignore-scripts --no-audit --no-fund playwright-core@1.56.1
COPY tools/profile-reader/grid.js tools/reels-reader/server.mjs tools/reels-reader/tiktok-playlists.mjs tools/reels-reader/tiktok-channel.mjs tools/reels-reader/tiktok-account.mjs tools/reels-reader/tiktok-apify.mjs ./
USER node
ENV CHROMIUM_PATH=/usr/bin/chromium-browser
CMD ["node", "server.mjs"]
