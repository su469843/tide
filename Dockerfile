# syntax=docker/dockerfile:1

# ---- Stage 1: build the web UI ----
FROM node:22-alpine AS web
WORKDIR /src/webui
COPY webui/package.json webui/package-lock.json ./
RUN npm ci
COPY webui/ ./
RUN npm run build

# ---- Stage 2: build the static Go binary with the UI embedded ----
FROM golang:1.25-alpine AS build
RUN apk add --no-cache git ca-certificates
WORKDIR /src
ENV CGO_ENABLED=0 GOOS=linux GOFLAGS=-mod=mod
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# Use the UI built in stage 1 (embed.go requires webui/dist).
COPY --from=web /src/webui/dist ./webui/dist
RUN go build -trimpath -ldflags "-s -w" -o /out/tide .

# ---- Stage 3: minimal runtime ----
FROM alpine:3.20 AS runtime
RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -g 10001 -S tide \
    && adduser -u 10001 -S -G tide -h /app tide
WORKDIR /app
COPY --from=build /out/tide ./tide
# Persistent data (SQLite DB, uploads, runtime plugins) lives under /app/data.
RUN mkdir -p /app/data && chown -R tide:tide /app
VOLUME ["/app/data"]
USER 10001:10001
ENV TZ=Asia/Shanghai
EXPOSE 3910
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3910/api/health >/dev/null 2>&1 || exit 1
ENTRYPOINT ["./tide"]
