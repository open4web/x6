# x6 优化分析

测量日期：2026-12-04。同一天按下面的顺序落地，并升级到 React 18.3.1。

本地 `dist/` 可以重新 `yarn build` 得到。不要拿 2026-11-06 那份入口（gzip 429KB，且当时开着 profiling）当作现在的体积。

## 本轮已落地

| 优先级 | 改动 | 结果 |
| --- | --- | --- |
| P0 | 购物车拆成三份 context。菜卡只收自己的数量行，并用 `React.memo` | `useCartLines` / `usePosSession` / `usePosChrome`。数量行引用没变的卡跳过渲染 |
| P0 | 结算弹层、选桌、登录二维码在第一次打开时再加载 | 入口 sourcemap 没有 `qrcode`、`PayChannel`、`PaymentDialog`、`TablePicker` |
| P1 | `tPos` 启动只合并中文和英文。其它语言按 locale 加载 JSON 切片 | 入口没有 `posCatalog.ts` / `extraUi.ts`，也没有日文、法文词条 |
| P1 | 菜品照片改为 `<img loading="lazy" decoding="async">` | `ProductCardLayouts` 不再用 CSS `backgroundImage` 拉菜图 |
| P2 | 删未引用模块、热路径 `console.log`、未使用直接依赖，以及 vite 里没用的 `packages/` 别名扫描 | 构建通过后卸掉 `@apollo/client`、`graphql`、`graphql-tag`、`zod`、`@hookform/resolvers` |
| 升级 | React 与 ReactDOM `^18.3.1`，入口改为 `createRoot` | 没有包一层 `StrictMode`。`@types/react` `^18.3.18` |

`App.tsx` 里和 `dashboard={HomeDashboard}` 重复的 `path="/"` 已去掉。首页仍由 `HomeDashboard` 包在 `PosErrorBoundary` 里挂 `MyHome`。

## 这次构建

`yarn test`：26 通过，0 失败。`yarn vite build` 通过。`index.html` 只有一条 module script，没有 `modulepreload`。

| chunk | 原始 | gzip -9 |
| --- | --- | --- |
| `index.3d0aeb53.js` | 1206 KiB | 375 KiB |
| `PaymentDialog.996bc236.js` | 15 KiB | 5.9 KiB |
| `TablePicker.441d2661.js` | 10 KiB | 3.8 KiB |
| `browser.*.js`（`qrcode`） | — | 9.4 KiB |
| `Handover.*.js` | 862 KiB | 270 KiB |
| `MyDataDrawer.*.js` | 387 KiB | 102 KiB |
| `ScanCode.*.js` | 330 KiB | 98 KiB |

入口 sourcemap 的 `sources` 里没有 antd、recharts、html5-qrcode、`react-dom.profiling`。有 `react-dom.production`。Vite 仍会警告有的 chunk 超过 100 KiB。不要为此加 `manualChunks`。

中文「开始值班」和英文 “Payment succeeded” 在入口里。法文 “Paiement réussi” 和日文「検索」不在入口里。

## 购物车怎么拆的

三份 context 钉在 `globalThis` 上，避免 Vite 热更新换掉 context 对象：

- `__x6PosCartLines`：`cartItems`、`holdOrders`
- `__x6PosSession`：门店、登录步骤、是否显示菜图、是否已开班
- `__x6PosChrome`：抽屉、值班弹层、飞单、付款监听、订单同步进度、未支付离开

`CartWatchers` 只读 chrome。`MyProducts` 订阅购物车行，用 `useStableProductLines` 给每道菜一份稳定的数量数组。`MyCard` 自己算选中规格的数量。`MyHome` 的 `handleClick` 是 `useCallback`，读 `cartRef`，再用函数式 `setCartItems`，这样点餐墙的 `memo` 不会因为父组件重绘而失效。加菜 toast 在 `setState` 外面，固定 `toastId` 为 `cart-qty` / `cart-add`。

没有加状态库。没有开 `StrictMode`。

`showProductImage === false` 表示要显示照片。`usePhoto = !showProductImage && !!item.img`。不要把这个标志的含义反过来。

## 文案切片

作者源仍是 `src/i18n/posCatalog.ts` 和 `src/i18n/extraUi.ts`。`scripts/split-pos-catalog.ts` 写出 `src/i18n/catalog/pos/<locale>.json` 和 `catalog/extra/<locale>.json`。改完源文件后重新跑脚本（`yarn tsx scripts/split-pos-catalog.ts`）。`src/i18n/catalogSync.test.ts` 会核对 JSON 和 TS 是否一致。

`t.ts` 只静态导入 zh 和 en。其余语言是显式的 `import('./catalog/...')`。`AppearanceMenu` 先 `ensurePosCatalog` 再 `setLocale`。`Layout` 只在该 locale 还没加载完时才增加 remount key。

## 删掉的文件

- `src/contexts/AuthContext.tsx`、`src/hooks/useAuth.tsx`
- `src/contexts/TitleContext.tsx`、`src/hooks/useTitle.tsx`
- `src/common/ScanPayTab.tsx`、`src/common/Seats.tsx`、`src/common/Seat.tsx`
- `src/themes/chiptuneTheme.ts`、`src/themes/ThemeSwapper.tsx`
- `src/pages/home/Components/MyCardWithScroll.tsx`

`common/login.tsx` 仍被 `MyAuthProvider` 使用。`packages/` 里 vendored 的 react-admin 这轮没删。`vite.config.ts` 不再扫描它做别名。

`common/MyData.tsx` 仍是顶栏当日销售按钮。打印机那截已经不会请求的 state 已去掉，点击行为没变。

## 刻意没做

- 不改 `docs/pos-combo.md` 和 `comboMatch.ts` 里 `toFixed(4)` 的分摊。金额改成分是另一份设计。
- 链路探针保持 `GET /v1/system/auth/heartbeat?probe=1`。POST 会写 Redis。
- 不给 antd、recharts、html5-qrcode 加 `manualChunks`。上次强行命名时，lodash 被卷进首屏并 `modulepreload`。
- 订单列表的 GET 仍把短 `filter` 放在 query 里。改 POST 会动接口。
- `FetchData` 默认成功仍弹 Snackbar。菜谱三个请求已经 `quiet=true`。不改其余成功提示。
- 首页和购物车各有一个 `TablePicker`，都改成懒加载，没有合成一个。
- 没有包 `StrictMode`。
- 生产 profiling、`define`、hidden sourcemap、nginx gzip、系统字体，沿用上一轮，没有再改。

## 上次报告里已经在的

这些没有重做。

- 交接班、当日销售、摄像头扫码、充值、门店管理、菜品管理都是第一次用到才 `import()`。
- 生产构建不替换 `react-dom` profiling。只有 `vite` 开发模式且 `VITE_REACT_PROFILING=1` 才开。
- `build.sourcemap` 在生产是 `'hidden'`。镜像里删掉 `*.map`。
- nginx 已开 gzip，`/assets/` 一年 immutable，`index.html` 和 `version.json` 不缓存。
- 顶栏时钟是 `AppBarClock`。菜谱 2 分钟内不回源。库存写入走 `requestIdleCallback`。
- 规格选择在 `MyCard` 自己的 state 里。记住登录存的是 `deviceToken`。
- 购物车按门店写入 `localStorage`。付款码 120ms 缓冲。订单轮询有退避。`PosErrorBoundary` 包住点餐页。`yarn test` 在 CI 里跑在构建前。

## 收银机上还要看的

自动化没打开浏览器。登录挡住了完整点餐。上机时看这四件事：

1. 一个分类里点一道菜，没点中的菜卡不重绘。打开订单抽屉、同步进度从 0 到 100，菜卡也不重绘。
2. 打开结算能出二维码，打开选桌能选桌。摄像头扫码、交接班、当日销售仍是第一次打开才下载。
3. 中文文案不缺。切到英文时 `tPos` 能读到已有的 en 词条。切到日文或法文时，对应 chunk 下载后再出词。
4. 加菜 toast 仍是一条，不会叠成一串。
