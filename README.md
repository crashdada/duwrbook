# 拾错 · WrongBook（中学全科智能错题本）

面向家庭/个人自用的极简网页版错题本：手机浏览器拍试卷自动去手写采集 → 结构化错题本管理 → 举一反三生成变式新题（理科自动独立复算验算）→ A4 纸张一键排版打印。

## 1. 通过 GitHub Actions 发布到 Docker Hub（推荐）

仓库已内置 [`.github/workflows/docker-publish.yml`](.github/workflows/docker-publish.yml)，推送代码到 `main` 或打 `v*` 标签时，会自动构建 `linux/amd64`（x86）镜像并推送到你的 Docker Hub（同时打 `latest` 和 `VERSION` 文件对应的版本号标签）。

### 首次配置（只需 3 步）
1. 在 Docker Hub 的 **Account Settings → Personal access tokens** 创建一个具有 `Read & Write` 权限的 Token。
2. 在你的 GitHub 仓库进入 **Settings → Secrets and variables → Actions → New repository secret**，添加 2 个 Secret：
   - `DOCKERHUB_USERNAME`：你的 Docker Hub 用户名
   - `DOCKERHUB_TOKEN`：刚才创建的 Docker Hub Access Token
3. 将本项目推送到 GitHub 的 `main` 分支，Actions 即会自动构建并推送 `<你的用户名>/wrongbook:latest` 与 `<你的用户名>/wrongbook:0.3.0`。

### x86 NAS 极简部署与一键更新（无需在 NAS 上存源码/编译）
在 NAS 上新建一个目录（如 `/volume1/docker/wrongbook`），只需放入 2 个文件：
- 将 [`docker-compose.nas.yml`](docker-compose.nas.yml) 改名为 `docker-compose.yml`，并把其中的 `your-dockerhub-username` 改成你的 Docker Hub 用户名；
- 放入 [`update.sh`](update.sh)。

首次启动或以后每次发布新版本后，在 NAS 该目录执行一条命令即可：

```bash
bash update.sh
```

脚本会自动完成：**备份 `data/wrongbook.db`（保留最近 10 份）→ 拉取 Docker Hub 最新镜像 → 平滑重启容器 → 清理旧镜像 → 校验 `/api/health` 新版本号**。

> 提示：在网页 **「设置 → 版本与 Docker 更新」** 中填入 `https://raw.githubusercontent.com/<你的GitHub用户名>/<仓库名>/main/VERSION`，即可在网页端一键检查远程是否有新版本。

## 2. NAS 本地源码直接构建部署（备选）

如果不想走 Docker Hub，也可以直接把整个 `wrongbook` 目录上传到 NAS，执行：

```bash
docker compose up -d --build
```

启动后在局域网浏览器访问：`http://<你的NAS内网IP>:8080`。所有数据库（`wrongbook.db`）、图片（`uploads/`）和配置（`settings.json`）均保存在宿主机 `./data` 目录。

## 2. 本机 Windows 本地运行

```powershell
# 1. 安装后端依赖（首次）
python -m venv .venv
.\.venv\Scripts\pip install -r backend\requirements.txt

# 2. 构建前端（首次或修改前端后）
cd frontend
npm install
npm run build
cd ..

# 3. 启动一体化服务
.\.venv\Scripts\uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8080
```

浏览器打开 `http://127.0.0.1:8080` 即可使用（局域网手机可访问 `http://<本机局域网IP>:8080`）。
