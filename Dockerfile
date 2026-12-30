# Stage 1: Build React + TypeScript + Vite SPA
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY VERSION /build/VERSION
COPY frontend/ ./
RUN mkdir -p public/geo && cp node_modules/world-atlas/countries-110m.json public/geo/world-110m.topojson
RUN npm run build

# Stage 2: Lightweight Python 3.12 slim runtime serving FastAPI + compiled SPA
FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/app/lumena_data \
    DATABASE_URL=sqlite+aiosqlite:////app/lumena_data/lumena.db

WORKDIR /app
RUN pip install --no-cache-dir uv

COPY VERSION /app/VERSION
COPY backend/ /app/backend/
WORKDIR /app/backend
RUN uv pip install --system --no-cache .
COPY --from=frontend-builder /build/frontend/dist /app/backend/frontend_dist

RUN mkdir -p /app/lumena_data/datasets && useradd --create-home lumena && chown -R lumena:lumena /app
USER lumena

EXPOSE 4050
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:4050/api/v1/health')" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "4050"]
