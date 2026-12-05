# 基础 Agent App、H5 和小程序

移动工程位于本前端仓库中，基于芋道官方 MIT 的 [yudao-ui-admin-uniapp](https://github.com/yudaocode/yudao-ui-admin-uniapp)。装配脚本锁定上游提交并复用 uni-app、租户选择、登录、token 刷新、请求拦截和用户状态。两页主导航为「助手」与「我的」。第一版面向登录的员工，适用于企业客服、内部服务台和企业自己的业务 Agent。

完整 Yuxi 原生网页工作台已经有聊天、模型选择、工具与知识功能，手机浏览器入口为 /m/workbench。轻量网页 /m/agent 和此 uni-app 入口共用 /admin-api/ai-platform/assistants 下的员工聊天契约。小程序页面使用原生 picker 和输入框，调用同一份后端会话数据。

## 准备与构建

```sh
python3 mobile/prepare.py ../agent-client
cd ../agent-client
corepack pnpm install --frozen-lockfile
corepack pnpm build:h5
corepack pnpm build:mp-weixin
corepack pnpm build:app
```

在生成目录的 env/.env.production.local 中配置 VITE_SERVER_BASEURL（同域或本企业 HTTPS 网关地址，含 /admin-api）、VITE_UPLOAD_BASEURL、VITE_WX_APPID、VITE_UNI_APPID。示例默认连接本机服务，正式域名、合法服务器域名、签名及各渠道账号由部署者配置。手机直连时 localhost 指手机本身。App 构建输出是供 HBuilderX 或原生打包使用的资源，生成安装包还需签名。微信开发者工具可导入 dist/build/mp-weixin 做预览和真机验收。各平台发布遵循各自流程。[微信分包说明](https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages/)

可用本仓的 `python3 mobile/verify_builds.py ../agent-client/dist/build` 检查三份输出与微信分包文件大小。升级时更新 sources.json，再运行构建及正常入口验收。prepare.py 要求空目标目录，保护已修改的工作副本。

## 助手与模型如何接入

| 能力 | 主责 |
| --- | --- |
| 登录、租户与身份 | 复用芋道员工移动登录及 System，页面与 Java 均校验 ai-platform:assistant:use。 |
| 助手选择 | /admin-api/ai-platform/assistants/catalog 返回允许使用的客服、内部服务台等助手。 |
| 模型选择 | /admin-api/ai-platform/assistants/{code}/models 返回该租户、该助手开通的模型别名。首条和后续消息可传 model。默认沿用会话或助手模型。模型凭据仅在服务端保存。 |
| 对话与历史 | 复用现有 sessions、messages 和个人历史接口，以请求标识去重，用户和租户分别隔离。各端通过 SSE 订阅文本增量和工具卡。切换设备可打开同一条员工会话并处理工具审批。断线按事件游标恢复；事件过期时回读持久快照。 |

H5 复用上游 fetch 流式读取，微信小程序复用上游分块接收，App 使用 HTML5+ XMLHttpRequest 的进度事件。三端共用同一个会话状态处理模块。

## 后台维护

员工账号、租户、角色和助手菜单由芋道 System 维护，模型供应商、Agent、提示词、知识和会话由现有 AI 工作台维护。在当前固定版中，没有查到面向客户 App 安装包的独立版本发布中心。上游员工端的版本页面显示当前版本，小程序已提供平台更新提示。

如果要管理 Android/iOS 新版本、安装包、升级策略和历史版本，DCloud 有现成的 uni-upgrade-center。其后台是 uni-admin 插件，服务部署在 uniCloud，接入芋道菜单和租户权限制约需另外适配。当前工程没有安装或开通该服务。微信小程序发版由微信平台管理。[DCloud 升级中心](https://doc.dcloud.net.cn/uniCloud/upgrade-center)

此基础 App 不包含商城。面向公众的客服若要开放，需要独立的会员或访客身份、额度和滥用防护，不能把员工管理接口直接开放。
