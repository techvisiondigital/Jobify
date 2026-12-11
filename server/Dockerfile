# Google Cloud Run image for the Jobify API
FROM node:20-slim
ENV NODE_ENV=production \
    TRUST_PROXY_HOPS=1 \
    LOCAL_UPLOAD_DIR=/tmp/jobify-uploads
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
USER node
# Cloud Run supplies PORT (default 8080)
CMD ["node", "src/index.js"]
