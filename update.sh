#!/usr/bin/env bash
set -euo pipefail

# 拾错 WrongBook — x86 NAS Docker 一键安全更新脚本
# 同时兼容两种部署模式：
#   1) Docker Hub 镜像拉取模式（推荐，NAS 目录只需 docker-compose.yml + update.sh）
#   2) 本地源码构建模式（目录含 Dockerfile）

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

PORT="${WRONGBOOK_PORT:-8080}"

if docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD="docker compose"
else
  COMPOSE_CMD="docker-compose"
fi

# 尝试从运行中的容器读取当前版本
OLD_VER="unknown"
if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/tmp/wb_old.json 2>/dev/null; then
  OLD_VER="$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' /tmp/wb_old.json || echo unknown)"
  rm -f /tmp/wb_old.json
elif [ -f "VERSION" ]; then
  OLD_VER="$(tr -d '[:space:]' < VERSION)"
fi

echo "==> [1/4] 当前运行版本：v${OLD_VER}"

# 1. 更新前自动备份数据库（保留最近 10 份）
if [ -f "data/wrongbook.db" ]; then
  mkdir -p data/backups
  TS="$(date +%Y%m%d_%H%M%S)"
  BACKUP_FILE="data/backups/wrongbook_v${OLD_VER}_${TS}.db"
  cp "data/wrongbook.db" "$BACKUP_FILE"
  echo "==> [2/4] 已自动备份数据库至：${BACKUP_FILE}"
  ls -1t data/backups/wrongbook_*.db 2>/dev/null | tail -n +11 | xargs -r rm -f
else
  echo "==> [2/4] 首次部署或暂无数据库，跳过备份"
fi

# 2. 自动识别：镜像拉取模式 vs 本地构建模式
if [ ! -f "Dockerfile" ] || [ "${UPDATE_MODE:-}" = "pull" ]; then
  echo "==> [3/4] 镜像模式：正在从 Docker Hub 拉取最新镜像并重启..."
  $COMPOSE_CMD pull
  $COMPOSE_CMD up -d
else
  echo "==> [3/4] 源码构建模式：正在更新代码并重新构建镜像..."
  if [ -d ".git" ]; then
    git pull --ff-only
  fi
  $COMPOSE_CMD up -d --build
fi

# 3. 清理旧的悬空镜像，节省 NAS 空间
docker image prune -f >/dev/null 2>&1 || true

# 4. 健康检查校验新版本
echo "==> [4/4] 正在校验服务健康状态..."
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/tmp/wb_new.json 2>/dev/null; then
    echo "✅ 更新成功！服务响应：$(cat /tmp/wb_new.json)"
    rm -f /tmp/wb_new.json
    exit 0
  fi
  sleep 1
done

echo "⚠️ 容器已启动，但健康检查超时，请执行 docker logs wrongbook 查看日志。"
exit 1
