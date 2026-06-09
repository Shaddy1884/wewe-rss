# QZWeread RSS

更优雅的微信公众号订阅方式。

## 功能

- v3.x版本直连微信读书API，内置Cookie自动续期，告别账号频繁失效
- 支持微信公众号订阅（基于微信读书）
- 获取公众号历史发布文章
- 后台自动定时更新内容
- 微信公众号RSS生成（支持`.atom`、`.rss`、`.json`格式)
- 支持全文内容输出，让阅读无障碍
- 所有订阅源导出OPML

## 部署

### MySQL 部署

1. 在本机或构建机上构建 MySQL 版镜像

```sh
docker build -t qzweread-rss:v3.0.0 --target qzweread-rss --progress=plain .
```

2. 保存镜像为 tar 包

```sh
docker save qzweread-rss:v3.0.0 -o qzweread-rss-v3.0.0.tar
```

3. 上传镜像和 Compose 文件到目标服务器

```sh
ssh user@server 'mkdir -p /opt/qzweread-rss'
scp qzweread-rss-v3.0.0.tar docker-compose.yml user@server:/opt/qzweread-rss/
```

4. 在目标服务器加载镜像

```sh
cd /opt/qzweread-rss
docker load -i qzweread-rss-v3.0.0.tar
```

5. 创建 Docker 网络

```sh
docker network create qzweread-network
```

6. 启动 MySQL

```sh
docker run -d \
  --name db \
  -e MYSQL_ROOT_PASSWORD=123456 \
  -e TZ='Asia/Shanghai' \
  -e MYSQL_DATABASE='qzweread-rss' \
  -v qzweread_db_data:/var/lib/mysql \
  --network qzweread-network \
  mysql:8.3.0 --mysql-native-password=ON
```

7. 按需修改 `docker-compose.yml` 中的 `DATABASE_URL`、`AUTH_CODE`、`SERVER_ORIGIN_URL`。

8. 启动服务

```sh
docker compose -f docker-compose.yml up -d
```

### SQLite 部署

1. 在本机或构建机上构建 SQLite 版镜像

```sh
docker build -t qzweread-rss-sqlite:v3.0.0 --target qzweread-rss-sqlite --progress=plain .
```

2. 保存镜像为 tar 包

```sh
docker save qzweread-rss-sqlite:v3.0.0 -o qzweread-rss-sqlite-v3.0.0.tar
```

3. 上传镜像和 Compose 文件到目标服务器

```sh
ssh user@server 'mkdir -p /opt/qzweread-rss'
scp qzweread-rss-sqlite-v3.0.0.tar docker-compose.sqlite.yml user@server:/opt/qzweread-rss/
```

4. 在目标服务器加载镜像

```sh
cd /opt/qzweread-rss
docker load -i qzweread-rss-sqlite-v3.0.0.tar
```

5. 创建数据目录

```sh
mkdir -p data
```

6. 按需修改 `docker-compose.sqlite.yml` 中的 `AUTH_CODE`、`SERVER_ORIGIN_URL`。

7. 启动服务

```sh
docker compose -f docker-compose.sqlite.yml up -d
```

SQLite 数据库文件会保存在 `./data/qzweread-rss.db`。重建容器不会删除该文件，迁移或备份时保留 `data` 目录即可。

### 本地部署

使用 `pnpm install && pnpm run -r build && pnpm run start:server` 命令 (可配合 pm2 守护进程)

**详细步骤** (SQLite示例)：

```shell
# 需要提前声明环境变量,因为prisma会根据环境变量生成对应的数据库连接
mkdir -p data
export DATABASE_URL="file:$(pwd)/data/qzweread-rss.db"
export DATABASE_TYPE="sqlite"
# 删除mysql相关文件,避免prisma生成mysql连接
rm -rf apps/server/prisma
mv apps/server/prisma-sqlite apps/server/prisma
# 生成prisma client
npx prisma generate --schema apps/server/prisma/schema.prisma
# 生成数据库表
npx prisma migrate deploy --schema apps/server/prisma/schema.prisma
# 构建并运行
pnpm run -r build
pnpm run start:server
```

## 环境变量

| 变量名                   | 说明                                                                  | 默认值          |
| ------------------------ | --------------------------------------------------------------------- | --------------- |
| `DATABASE_URL`           | 数据库地址。MySQL 示例：`mysql://root:123456@db:3306/qzweread-rss`    | -               |
| `DATABASE_TYPE`          | 数据库类型。使用 SQLite 时填写 `sqlite`                               | `mysql`         |
| `AUTH_CODE`              | 服务端接口请求授权码。空字符或不设置时不启用，`/feeds` 路径不需要授权 | -               |
| `SERVER_ORIGIN_URL`      | 服务端外部访问地址，用于生成 RSS 完整链接                             | -               |
| `MAX_REQUEST_PER_MINUTE` | 每分钟最大请求次数                                                    | `60`            |
| `FEED_MODE`              | 输出模式，可选值 `fulltext`。全文模式会使接口响应变慢并占用更多内存   | -               |
| `CRON_EXPRESSION`        | 定时更新订阅源 Cron 表达式                                            | `35 5,17 * * *` |
| `UPDATE_DELAY_TIME`      | 连续更新公众号时的间隔秒数，用于降低触发微信读书限流的概率            | `60`            |
| `ENABLE_CLEAN_HTML`      | 是否开启正文 HTML 清理                                                | `false`         |

## 使用方式与账号状态

1. 打开 `/dash`，输入部署时配置的 `AUTH_CODE` 登录管理页面。
2. 进入账号管理，点击添加账号。页面会自动生成微信读书登录二维码，使用微信扫码确认登录。
3. 登录成功后，系统会自动提取并保存微信读书 Cookie，并定时保活。
4. 进入公众号源，点击添加，粘贴微信公众号文章链接，例如 `https://mp.weixin.qq.com/s/xxxxxx`。
5. 系统会从文章链接解析公众号信息，通过微信读书通道拉取文章并生成 RSS。

账号状态：

| 状态 | 说明                               |
| ---- | ---------------------------------- |
| 启用 | 正常使用该账号拉取微信读书内容     |
| 禁用 | 暂停使用该账号                     |
| 失效 | 账号登录状态失效，需要重新扫码登录 |

## 本地开发

1. 安装 nodejs 20 和 pnpm
2. 修改环境变量：

   ```sh
   cp ./apps/web/.env.local.example ./apps/web/.env
   cp ./apps/server/.env.local.example ./apps/server/.env
   ```

3. 执行 `pnpm install && pnpm run build:web && pnpm dev`

   **注意：此命令仅用于本地开发，不要用于部署！**

4. 前端访问 `http://localhost:5173`，后端访问 `http://localhost:4001`

## 风险声明

v3.0起已移除第三方转发服务依赖，直连微信读书API。Cookie凭证仅存储在本地数据库中，不会发送给任何第三方。

## 贡献者

## License
