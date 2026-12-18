# 基础 Agent App 和小程序

移动工程位于本前端仓库中，基于芋道官方 MIT 的 [yudao-ui-admin-uniapp](https://github.com/yudaocode/yudao-ui-admin-uniapp)。装配脚本锁定上游提交并复用 uni-app、租户选择、登录、token 刷新、请求拦截和用户状态。两页主导航为「助手」与「我的」。第一版面向登录的员工，适用于企业客服、内部服务台和企业自己的业务 Agent。

手机浏览器统一使用轻量网页 /m/agent，本工程只发布 App 与微信小程序，不再分发 uni-app H5。完整 Yuxi 原生工作台 /m/workbench 面向平板和桌面，窄屏打开时会提示改用 /m/agent。/m/agent 和此 uni-app 入口共用 /admin-api/ai-platform/assistants 下的员工聊天契约。小程序页面使用原生 picker 和输入框，调用同一份后端会话数据。

## 准备与构建

```sh
python3 mobile/prepare.py ../agent-client
cd ../agent-client
corepack pnpm install --frozen-lockfile
corepack pnpm build:mp-weixin
corepack pnpm build:app
```

在生成目录的 env/.env.production.local 中配置 VITE_SERVER_BASEURL（同域或本企业 HTTPS 网关地址，含 /admin-api）、VITE_UPLOAD_BASEURL、VITE_WX_APPID、VITE_UNI_APPID。示例默认连接本机服务，正式域名、合法服务器域名、签名及各渠道账号由部署者配置。手机直连时 localhost 指手机本身。App 构建输出是供 HBuilderX 或原生打包使用的资源，生成安装包还需签名。微信开发者工具可导入 dist/build/mp-weixin 做预览和真机验收。各平台发布遵循各自流程。[微信分包说明](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/)

可用本仓的 `python3 mobile/verify_builds.py ../agent-client/dist/build` 检查 App 与小程序两份输出及微信分包文件大小。升级时更新 sources.json，再运行构建及正常入口验收。prepare.py 要求空目标目录，保护已修改的工作副本。

## 助手与模型如何接入

| 能力 | 主责 |
| --- | --- |
| 登录、租户与身份 | 复用芋道员工移动登录及 System，页面与 Java 均校验 ai-platform:assistant:use。 |
| 助手选择 | /admin-api/ai-platform/assistants/catalog 返回允许使用的客服、内部服务台等助手。 |
| 模型选择 | /admin-api/ai-platform/assistants/{code}/models 返回该租户、该助手开通的模型别名。首条和后续消息可传 model。默认沿用会话或助手模型。模型凭据仅在服务端保存。 |
| 对话与历史 | 复用现有 sessions、messages 和个人历史接口，以请求标识去重，用户和租户分别隔离。各端通过 SSE 订阅文本增量和工具卡。切换设备可打开同一条员工会话并处理工具审批。断线按事件游标恢复；事件过期时回读持久快照。 |

微信小程序复用上游分块接收，App 使用 HTML5+ XMLHttpRequest 的进度事件；门户 /m/agent 使用 fetch 流式读取。三处共用同一个会话状态处理模块。

## 后台维护

| 要维护的内容 | 当前入口或配置来源 | 何时生效 |
| --- | --- | --- |
| 员工、租户、角色与助手使用权限 | 芋道 System 的用户、角色、菜单和租户套餐。员工客户端登录后读取权限。 | 后端按已授权的员工身份校验请求。 |
| Agent、提示词、知识库、模型供应商与模型 | AI 工作台和 Yuxi 引擎。 | 按引擎资源及会话的配置生效。 |
| 某租户的员工端开放哪些助手、模型别名、工具审批及结果字段 | Java 服务端的 `yudao.ai-workshop.tenants`。员工端通过 catalog、models 和会话接口获取数据。 | 部署者加载服务配置后，各员工入口共用。 |
| App 内品牌、首页和协议 | 移动应用管理 → 应用配置。可以发布品牌名称、Logo、首页说明、默认助手、最多 8 个有序快捷入口，以及用户协议和隐私政策。 | 员工端打开或重新进入页面时读取已发布版本。 |
| Android / iOS 升级提示 | 同一菜单的“渠道升级”分别设置数字版本号、最低版本、灰度比例、商店或下载地址和更新说明。 | 新版企业助手按已登录员工稳定分组。低于最低版本先显示升级页；员工点按钮后打开 HTTPS 地址。 |
| 安装后的桌面名称与图标、AppID、网关、签名、实际安装包版本 | 移动工程 env、manifest.config.ts 及打包工具。 | 重新构建对应客户端。 |

### 配置发布

1. 在集成服务的数据源执行 Java 仓库的 `sql/mysql/mobile-app.sql`，在 System 数据源执行 `sql/mysql/mobile-app-menu.sql`。部署配套的 Java 集成服务和网关，再更新后台网页和移动包。已有聊天客户端继续使用原会话 API。
2. 给目标租户套餐和管理角色分配“移动应用管理 → 应用配置”。`mobile-app:settings:query` 允许查看，`mobile-app:settings:publish` 允许发布。员工客户端读取本租户已发布配置使用自己的登录身份。
3. 在后台编辑并点击“发布配置”。版本冲突时重新加载后再编辑。发布历史显示最近 50 次发布，载入历史或初始配置后再次发布即可恢复。未发布过的租户使用企业助手默认值。
4. 首页可链接到本租户已开通的助手、“我的”、用户协议及隐私政策。协议以纯文本显示，留空时沿用包内文本。选择租户后，注册页在登录前也可以读取该租户公开的协议内容。

客户端接口为 `GET /admin-api/ai-platform/mobile-app/client?channel=h5&build=0`。渠道取 h5、weixin、android 或 ios。原生端传实际数字版本号。最低版本优先于灰度比例；达到最新版本后不提示升级。配置门槛由接入该协议的客户端执行。门户 /m/agent（h5 渠道）和微信端使用各自分发机制，微信启动阶段复用上游更新管理器提示重新载入。[微信更新管理器](https://developers.weixin.qq.com/miniprogram/dev/api/base/update/wx.getUpdateManager.html)

签名、安装包托管或商店发布通过产品方的渠道完成。支付应用、OAuth 客户端、模型供应商继续使用各自的管理入口。

员工端“我的”提供用户与租户信息、两份协议和退出登录。面向公众的产品需要另外接入会员或访客身份。
