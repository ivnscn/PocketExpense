FROM node:22-alpine AS frontend-builder

WORKDIR /app

COPY frontend/package*.json ./
RUN npm install

COPY frontend/ ./

ENV DOCKER_BUILD=true
RUN npm run build

FROM alpine:3.21

ARG TARGETARCH
ARG PB_VERSION=0.25.9

RUN apk add --no-cache ca-certificates curl unzip tzdata && \
    addgroup -g 1000 -S pocketbase && \
    adduser -u 1000 -S -G pocketbase -H -h /pb pocketbase

WORKDIR /pb

RUN ARCH="${TARGETARCH:-amd64}" && \
    curl -fsSL "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${ARCH}.zip" -o /tmp/pb.zip && \
    unzip /tmp/pb.zip pocketbase -d /pb/ && \
    rm /tmp/pb.zip && \
    chmod +x /pb/pocketbase && \
    mkdir -p /pb/pb_data /pb/pb_public /pb/pb_hooks /pb/pb_migrations && \
    chmod 700 /pb/pb_data && \
    chown -R pocketbase:pocketbase /pb

COPY --chown=pocketbase:pocketbase ./pb_migrations /pb/pb_migrations
COPY --chown=pocketbase:pocketbase ./pb_hooks /pb/pb_hooks
COPY --chown=pocketbase:pocketbase --from=frontend-builder /app/dist /pb/pb_public

USER pocketbase

VOLUME ["/pb/pb_data"]

EXPOSE 8090

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8090/api/health || exit 1

CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data", "--publicDir=/pb/pb_public", "--hooksDir=/pb/pb_hooks", "--migrationsDir=/pb/pb_migrations"]
