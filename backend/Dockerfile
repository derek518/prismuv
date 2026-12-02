FROM node:22-alpine AS sdk-builder
WORKDIR /sdk
COPY sdk/package.json sdk/package-lock.json* sdk/tsconfig.json sdk/build.mjs ./
COPY sdk/src ./src
RUN npm install && npm run build

FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    PRISMUV_SDK_PATH=/app/sdk/dist/f.js \
    PRISMUV_SCHEMA_PATH=/app/db/schema.sql \
    PRISMUV_SKILL_PATH=/app/skill/SKILL.md

COPY backend/pyproject.toml ./
RUN uv pip install --system --no-cache .

COPY backend/src ./src
RUN uv pip install --system --no-cache --no-deps .

COPY db ./db
COPY skill ./skill
COPY --from=sdk-builder /sdk/dist/f.js /app/sdk/dist/f.js
