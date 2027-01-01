FROM node:20-alpine

WORKDIR /app
ENV PORT=80

COPY docker/server.mjs ./server.mjs
COPY dist ./dist

EXPOSE 80
CMD ["node", "server.mjs"]
