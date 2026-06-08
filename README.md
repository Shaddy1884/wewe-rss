<div align="center">
<img src="https://raw.githubusercontent.com/cooderl/qzweread-rss/main/assets/logo.png" width="80" alt="预览"/>

# [QZWeread RSS](https://github.com/cooderl/qzweread-rss)

更优雅的微信公众号订阅方式。

![主界面](https://raw.githubusercontent.com/cooderl/qzweread-rss/main/assets/preview1.png)
</div>

## ✨ 功能

- v3.x版本直连微信读书API，内置Cookie自动续期，告别账号频繁失效
- 支持微信公众号订阅（基于微信读书）
- 获取公众号历史发布文章
- 后台自动定时更新内容
- 微信公众号RSS生成（支持`.atom`、`.rss`、`.json`格式)
- 支持全文内容输出，让阅读无障碍
- 所有订阅源导出OPML

### 高级功能

- **标题过滤**：支持通过`/feeds/all.(json|rss|atom)`接口和`/feeds/:feed`对标题进行过滤
  ```
  {{ORIGIN_URL}}/feeds/all.atom?title_include=张三
  {{ORIGIN_URL}}/feeds/MP_WXS_123.json?limit=30&title_include=张三|李四|王五&title_exclude=张三丰|赵六
  ```

- **手动更新**：支持通过`/feeds/:feed`接口触发单个feedid更新
  ```
  {{ORIGIN_URL}}/feeds/MP_WXS_123.rss?update=true
  ```

## 🚀 部署

### MySQL 部署

1. 构建 MySQL 版镜像

```sh
docker build -t qzweread-rss:v3.0.0 --target qzweread-rss --progress=plain .
```

2. 创建 Docker 网络

```sh
docker network create qzweread-network
```

3. 启动 MySQL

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

4. 启动服务

```sh
docker compose -f docker-compose.yml up -d
```

`docker-compose.yml` 中的 `DATABASE_URL`、`AUTH_CODE`、`SERVER_ORIGIN_URL` 可按实际环境修改。

### SQLite 部署

1. 构建 SQLite 版镜像

```sh
docker build -t qzweread-rss-sqlite:v3.0.0 --target qzweread-rss-sqlite --progress=plain .
```

2. 创建数据目录

```sh
mkdir -p data
```

3. 启动服务

```sh
docker compose -f docker-compose.sqlite.yml up -d
```

SQLite 数据库文件会保存在 `./data/qzweread-rss.db`。重建容器不会删除该文件，迁移或备份时保留 `data` 目录即可。

[Nginx配置参考](https://raw.githubusercontent.com/cooderl/qzweread-rss/main/assets/nginx.example.conf)

### 本地部署

使用 `pnpm install && pnpm run -r build && pnpm run start:server` 命令 (可配合 pm2 守护进程)

**详细步骤** (SQLite示例)：

```shell
# 需要提前声明环境变量,因为prisma会根据环境变量生成对应的数据库连接
export DATABASE_URL="file:../data/qzweread-rss.db"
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

## ⚙️ 环境变量

| 变量名                   | 说明                                                                    | 默认值                      |
| ------------------------ | ----------------------------------------------------------------------- | --------------------------- |
| `DATABASE_URL`           | **必填** 数据库地址，例如 `mysql://root:123456@127.0.0.1:3306/qzweread-rss` | -                           |
| `DATABASE_TYPE`          | 数据库类型，使用 SQLite 时需填写 `sqlite`                               | -                           |
| `AUTH_CODE`              | 服务端接口请求授权码，空字符或不设置将不启用 (`/feeds`路径不需要)       | -                           |
| `SERVER_ORIGIN_URL`      | 服务端访问地址，用于生成RSS完整路径                                     | -                           |
| `MAX_REQUEST_PER_MINUTE` | 每分钟最大请求次数                                                      | 60                          |
| `FEED_MODE`              | 输出模式，可选值 `fulltext` (会使接口响应变慢，占用更多内存)            | -                           |
| `CRON_EXPRESSION`        | 定时更新订阅源Cron表达式                                                | `35 5,17 * * *`             |
| `UPDATE_DELAY_TIME`      | 连续更新延迟时间，减少被关小黑屋                                        | `60s`                       |
| `ENABLE_CLEAN_HTML`      | 是否开启正文html清理                                                    | `false`                     |

## 📱 使用方式

1. 进入账号管理，点击添加账号，粘贴微信读书Cookie。

   **Cookie获取方式**：在Chrome中打开 [weread.qq.com](https://weread.qq.com) 扫码登录 → F12 → Application → Cookies → weread.qq.com → 复制关键字段

   系统内置**每30分钟自动续期**Cookie，告别账号频繁失效。


2. 进入公众号源，点击添加，通过提交微信公众号分享链接，订阅微信公众号。
   **添加频率过高容易被封控，等24小时解封**

   <img width="400" src="./assets/preview3.png"/>

## 🔑 账号状态说明

| 状态       | 说明                                                                |
| ---------- | ------------------------------------------------------------------- |
| 今日小黑屋 | 账号被封控，等一天恢复。账号正常时可通过重启服务/容器清除小黑屋记录 |
| 禁用       | 不使用该账号                                                        |
| 失效       | 账号登录状态失效，需要重新登录                                      |

## 💻 本地开发

1. 安装 nodejs 20 和 pnpm
2. 修改环境变量：
   ```
   cp ./apps/web/.env.local.example ./apps/web/.env
   cp ./apps/server/.env.local.example ./apps/server/.env
   ```
3. 执行 `pnpm install && pnpm run build:web && pnpm dev`

   ⚠️ **注意：此命令仅用于本地开发，不要用于部署！**
4. 前端访问 `http://localhost:5173`，后端访问 `http://localhost:4001`

## ⚠️ 风险声明

v3.0起已移除第三方转发服务依赖，直连微信读书API。Cookie凭证仅存储在本地数据库中，不会发送给任何第三方。

## ❤️ 赞助

如果觉得 QZWeread RSS 项目对你有帮助，可以给我来一杯啤酒！

**PayPal**: [paypal.me/cooderl](https://paypal.me/cooderl)

## 👨‍💻 贡献者

<a href="https://github.com/cooderl/qzweread-rss/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=cooderl/qzweread-rss" />
</a>

## 📄 License

[MIT](https://raw.githubusercontent.com/cooderl/qzweread-rss/main/LICENSE) @cooderl
