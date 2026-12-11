# Container image for the Jobify API (Render or Google Cloud Run)
# Node.js 22 LTS: Node.js 20 is past end-of-life and upcoming AWS SDK releases need 22+.
FROM node:22-slim
ENV NODE_ENV=production \
    LOCAL_UPLOAD_DIR=/tmp/jobify-uploads
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
USER node
# The platform supplies PORT (Render: 10000, Cloud Run: 8080).
# Set per platform: Render CLIENT_IP_HEADER=cf-connecting-ip, Cloud Run TRUST_PROXY_HOPS=1.
CMD ["node", "src/index.js"]
