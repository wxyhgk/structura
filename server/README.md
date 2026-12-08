# 服务端

跑在服务器（或本机开发服务器）上的代码都在这里，页面里不会带上它们的 SDK 和 key。

| 目录 | 包名 | 是什么 | 怎么跑 |
|---|---|---|---|
| `ai/` | `@structura/ai` | AI 填写通式、从图片识别结构。服务器端是 Vite 插件 `structuraAi()`（`@structura/ai/server`），根入口里不调模型的部分（构建请求、校验回答）浏览器也能用 | 随 `npm run dev` / `npm run preview` 一起，在 `/api/ai/…` |
| `backend/` | `@structura/backend` | 模板库：用户自己的基团模板存在 SQLite 里，见 [backend/README.md](./backend/README.md)、[backend/API.md](./backend/API.md) | 独立进程 `npm run backend`（端口 25174），Vite 把 `/api/templates`、`/api/health` 转给它 |
| `backend/src/word.ts` | （同上） | 化合物表导出可编辑的 Word：Vite 插件 `structuraWord()`，交给本机的 chem2office | 随 `npm run dev` / `npm run preview` 一起，在 `/api/word` |

它们只用地基（`packages/core`）的包，不用绘图页和专利页。
