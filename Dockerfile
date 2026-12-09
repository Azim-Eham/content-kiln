# Deployment-prep Dockerfile (do NOT build or deploy in Stage 3)
FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4173
ENV DATA_DIR=/data
EXPOSE 4173
VOLUME ["/data"]
CMD ["node", "src/server.js"]
