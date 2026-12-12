FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY src ./src
COPY server.json glama.json LICENSE README.md ./

USER node

ENTRYPOINT ["node", "src/cli.js"]
