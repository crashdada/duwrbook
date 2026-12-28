# 阶段 1：构建前端静态文件
FROM node:22-alpine AS frontend-builder
WORKDIR /build
COPY VERSION ./VERSION
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# 阶段 2：轻量 Python 运行时（适配 x86_64 NAS）
FROM python:3.12-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    WRONGBOOK_DATA_DIR=/app/data \
    RUNNING_IN_DOCKER=1

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r ./backend/requirements.txt

COPY VERSION ./VERSION
COPY CHANGELOG.md ./CHANGELOG.md
COPY backend/ ./backend/
COPY --from=frontend-builder /build/frontend/dist ./frontend/dist

RUN mkdir -p /app/data/uploads

EXPOSE 8080

CMD ["uvicorn", "app.main:app", "--app-dir", "backend", "--host", "0.0.0.0", "--port", "8080"]
