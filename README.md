# 收纳簿 · ice-save

个人用的家庭收纳记录 PWA：拍照 → AI 识别 → 推荐放在哪 → 记录位置和足迹 → 随时搜「剪刀在哪」。

在线预览（示例数据）：https://iceeeeli.github.io/ice-save/

当前是 **前端 + Mock 数据** 阶段：数据存在浏览器 localStorage，AI 识别是模拟的。

## 本地运行

```bash
pnpm install
pnpm dev        # http://localhost:5180 ，同局域网手机可用 http://<电脑IP>:5180 访问
pnpm test       # 逻辑层单测（推荐算法 / 位置树 / mock API）
pnpm build
```

## 发布

push 到 `main` 后，`.github/workflows/deploy.yml` 会自动测试、构建并部署到 GitHub Pages（`VITE_BASE` 自动取仓库名）。
本地模拟子路径构建：`MSYS_NO_PATHCONV=1 VITE_BASE=/ice-save/ pnpm build`（Git Bash 需要 `MSYS_NO_PATHCONV=1`）。

## 页面

| 路由 | 说明 |
|---|---|
| `/` | 首页：搜索、最近收好的、房间 |
| `/capture` | 拍照录入：识别 → 推荐位置 → 收好（朱印动画） |
| `/items/:id` | 物品：位置（地址式）、换个地方、足迹 |
| `/locations[/:id]` | 位置树：房间 → 家具 → 层/格 → 收纳盒，占用环 / 七五一 |
| `/guide` | 收纳心法：日式收纳核心理念（精简版） |
| `/shelf/:id` | 货架 / 柜子设计：外尺寸、列、格（格 / 挂衣 / 抽屉）、门；拖收纳箱进去看效果；可切 3D 模式转着看、缩放；可建成位置 |
| `/house` | 全家视角：按户型模板（`lib/homePlan.ts`，我家 101 m²）把房间归位、新建缺的房间；2D 总览 + 3D 娃娃屋（墙剖到 1.1 m，含各房间家具） |
| `/room/:id` | 房间布局（俯视图）：房间尺寸、门窗；拖家具摆放，检查挡门窗、前方空间、过道，「帮我找位置」；可切 3D 模式 |
| `/settings` | 数据 / 恢复示例数据 |

## 结构

```
src/
  api/types.ts        页面只依赖这个 Api 接口
  api/mock/           Mock 实现 + 示例数据（换后端时整体替换）
  lib/suggest.ts      位置推荐规则：同类聚集 > 频率分区 > 尺寸 > 七五一余量
  lib/tree.ts         位置树工具：路径、后代、占用率
  lib/boxPlan.ts      一层放几个收纳箱、每个多大
  lib/shelf.ts        货架 / 柜子模型（列 × 格）、放置检查、吸附、推荐摆满
  components/Viewer3D.tsx 通用 3D 查看器（转 / 缩放 / 视角 / 点选，three.js 按需分包）
  components/Shelf3D.tsx  货架 / 柜子 3D 建模
  components/Room3D.tsx   房间 3D（娃娃屋：挡镜头的墙自动隐藏；buildRoom 供全家图复用）
  components/House3D.tsx  全家 3D
  lib/homePlan.ts         户型模板、房间归位匹配
  lib/roomPlan.ts     房间布局：门窗、家具占地、检查、找位置
  components/ pages/  UI
```

## 下一步：部署到 Mac mini

1. **后端**：Node（Fastify/Hono）+ SQLite + 照片存本地目录，实现 `src/api/types.ts` 里的接口
2. **前端切换**：`src/api/index.ts` 里把 `createMockApi()` 换成 `createHttpApi(baseUrl)`，`IS_MOCK = false`
3. **AI 识别**：在后端调用视觉模型（Key 只放 Mac 上），返回 `Recognition`；推荐可让模型在位置树里挑，`suggest.ts` 规则作兜底
4. **外出访问**：Mac 和手机装 Tailscale，用 `tailscale cert` 拿 HTTPS（PWA 安装、相机都需要 HTTPS）
5. **PWA**：加 Service Worker（如 `vite-plugin-pwa`），手机浏览器「添加到主屏幕」
6. **备份**：SQLite 文件 + 照片目录交给 Time Machine
