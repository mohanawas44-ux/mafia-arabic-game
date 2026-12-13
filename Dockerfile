FROM node:22-alpine

WORKDIR /app

# Install server dependencies
COPY package*.json ./
RUN npm install --omit=dev

# Install client dependencies & build production bundle
COPY client/package*.json ./client/
RUN npm --prefix client install
COPY client/ ./client/
RUN npm run build:client

# Copy server files and prebuilt APK (if present)
COPY server/ ./server/
COPY mafia-game.apk* ./

ENV PORT=7860
EXPOSE 7860

CMD ["node", "server/index.js"]
