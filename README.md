# yudao-yuxi-admin-vue3

企业员工管理后台，基于芋道 Vue 3 管理端扩展，移动工程也在本仓维护。页面通过 Java 接入服务访问业务能力；菜单、权限与租户的业务事实以 Java 管理面为准。

## 三仓布局与配套版本

三个独立代码仓平级放置，父目录不建 Git 仓，也不另建资料仓：

```text
yudao-yuxi/
├── yudao-yuxi-cloud/          # Java 管理面、接入服务与集成部署
├── yudao-yuxi-admin-vue3/     # 本仓：员工后台与移动工程
└── yudao-yuxi-agent-python/   # Python Agent 引擎及工作台前端
```

配套版本锁与部署入口是后端仓的 [integration](https://github.com/angke666/yudao-yuxi-cloud/tree/main/integration)。按该入口取得配套版本、准备服务并部署；本仓不另维护跨仓版本清单。

## 环境要求

以本仓 [package.json](package.json) 为准：

- Node.js：`^22.22.1 || >=24.11.0`；本机版本文件为 [.nvmrc](.nvmrc) 和 [.node-version](.node-version)。
- pnpm：`packageManager` 固定为 `pnpm@10.28.0`，统一使用 `corepack pnpm`，不混用 npm 或 yarn。
- 依赖版本以包清单、[工作区 catalog](pnpm-workspace.yaml) 与 [锁文件](pnpm-lock.yaml) 为准。

## 本地开发

在本仓根目录执行：

```sh
corepack pnpm install
corepack pnpm dev
```

`dev` 使用 `vite --mode env.local`。当前 [.env.local](.env.local) 配置的网关为 `http://localhost:48080`，接口前缀为 `/admin-api`。后端启动、菜单安装与租户授权按 integration 执行；启动前端不等于业务服务已就绪。不要将真实密钥或个人凭据写入随仓库提交的环境文件。

### 检查与生产构建

```sh
corepack pnpm ts:check
corepack pnpm lint
corepack pnpm build:prod
```

`ts:check` 先准备自动生成的类型声明，再执行类型检查；`lint` 执行 ESLint、Stylelint 与 Prettier 检查。

生产配置 [.env.prod](.env.prod) 的 `VITE_BASE_URL=''`、`VITE_API_URL=/admin-api`，通过门户同域的 `/admin-api` 访问网关，构建输出为 `dist-prod/`。静态资源与网关部署统一参照 integration。

## 内嵌工作台与构建依赖

[scripts/build-ai-studio.mjs](scripts/build-ai-studio.mjs) 默认读取同级 Python 仓的 `../yudao-yuxi-agent-python/frontend`，生成内嵌工作台到 `public/yuxi-studio/`。脚本会在该 frontend 目录安装锁定依赖并以 `yudao` mode 构建，所以需要配套 Python 仓，不只是本仓依赖。

- `YUXI_FRONTEND_DIR`：指定工作台 frontend 源码目录。
- `YUXI_STUDIO_ASSETS_DIR`：使用预构建资源，脚本检查 `studio-manifest.json` 及其引用。
- `corepack pnpm build:ai-studio`：单独生成工作台资源；`dev` 不自动执行此步骤。
- 工作台生成物不入库。

[ragflow-editor](integrations/ragflow-editor/) 是保留的历史集成，但当前 `build:prod` 仍包含其 ensure 步骤，可能下载并构建外部源码。生产构建顺序为：类型检查 → Yuxi 工作台 → RAGFlow editor ensure → 门户构建；业务不使用该入口不代表构建已经跳过它。

`build:local/dev/test/stage` 会构建 Yuxi 工作台，但不执行 RAGFlow ensure，不能替代生产构建覆盖范围。

## 移动入口

- `/m/agent`：轻量员工聊天网页。
- `/m/workbench`：原生工作台的手机浏览器入口。
- [移动工程说明](mobile/README.md)：uni-app 的 H5、微信小程序与 App 准备、构建及验收边界。
- [客服与移动端接入](https://github.com/angke666/yudao-yuxi-cloud/blob/main/integration/ai-business/enterprise-assistants/README.md)：配套服务接入。

移动端复用员工身份、租户、助手与模型授权。构建成功不代表真机、签名或渠道发布已验收。

## 代码导航

| 路径 | 用途 |
| --- | --- |
| [src/views/ai-platform](src/views/ai-platform/)、[src/api/ai-platform](src/api/ai-platform/) | 自有 AI 业务页面与接口 |
| [src/views/mobile-app](src/views/mobile-app/)、[src/api/mobile-app](src/api/mobile-app/) | 移动应用管理 |
| [src/views/ragflow](src/views/ragflow/)、[src/api/ragflow](src/api/ragflow/) | 历史 RAGFlow 集成 |
| [src/components](src/components/)、[src/layout](src/layout/)、[src/config](src/config/) | 共用组件、布局与基础配置 |
| [scripts](scripts/)、[integrations/ragflow-editor](integrations/ragflow-editor/) | 构建辅助 |
| [mobile](mobile/)、[tests](tests/) | 移动工程与测试 |
| [AGENTS.md](AGENTS.md) | 开发约定与检查要求 |

## 上游与许可

本仓基于 [yudaocode/yudao-ui-admin-vue3](https://github.com/yudaocode/yudao-ui-admin-vue3)，移动工程基于 [yudaocode/yudao-ui-admin-uniapp](https://github.com/yudaocode/yudao-ui-admin-uniapp)。自有集成代码采用 [MIT 许可](LICENSE)，上游版权与许可声明随源码保留；第三方依赖及外部构建产物按各自许可使用，分发时保留相应声明。
