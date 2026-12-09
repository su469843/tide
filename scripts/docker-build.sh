#!/usr/bin/env bash
# Build and (optionally) push our own Tide image.
#
#   IMAGE=docker.io/xkd/tide TAG=0.13.4 ./scripts/docker-build.sh
#   PUSH=1 IMAGE=docker.io/xkd/tide TAG=0.13.4 ./scripts/docker-build.sh
set -euo pipefail

IMAGE="${IMAGE:-docker.io/xkd/tide}"
TAG="${TAG:-$(git describe --tags --always --dirty 2>/dev/null || date +%Y%m%d)}"
PLATFORMS="${PLATFORMS:-linux/amd64,linux/arm64}"
PUSH="${PUSH:-0}"

cd "$(dirname "$0")/.."

echo "==> image: ${IMAGE}:${TAG}"
echo "==> platforms: ${PLATFORMS}"

if [ "$PUSH" = "1" ]; then
  docker buildx build --platform "$PLATFORMS" -t "${IMAGE}:${TAG}" -t "${IMAGE}:latest" --push .
else
  # Local single-arch build for testing on this machine.
  docker build -t "${IMAGE}:${TAG}" -t "${IMAGE}:latest" .
fi

echo "==> done: ${IMAGE}:${TAG}"
