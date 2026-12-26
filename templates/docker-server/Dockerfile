FROM node:{{node}}-bookworm-slim
{{#bun}}
COPY --from=oven/bun:1.5.0-slim /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx
{{/bun}}

WORKDIR /app
RUN chown node:node /app
USER node

{{#npm}}
COPY --chown=node:node package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
{{/npm}}
{{#bun}}
COPY --chown=node:node package.json bun.lock* ./
RUN bun install
{{/bun}}

COPY --chown=node:node . .
EXPOSE 3001
CMD ["{{pm}}", "run", "dev"]
