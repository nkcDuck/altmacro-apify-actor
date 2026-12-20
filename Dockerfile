FROM apify/actor-node:22 AS builder

COPY package*.json ./
RUN npm ci --include=dev --audit=false --fund=false

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM apify/actor-node:22

COPY package*.json ./
RUN npm ci --omit=dev --audit=false --fund=false

COPY --from=builder /usr/src/app/dist ./dist
COPY .actor ./.actor
COPY README.md ./

CMD ["npm", "start", "--silent"]
