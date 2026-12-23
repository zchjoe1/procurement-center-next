#!/usr/bin/env node
/**
 * 把 Next 的静态资源与 public 拷进 standalone 产物。
 *
 * ⛔ 为什么必须有这一步：`next build` 的 standalone 目录只包含 server.js 与裁剪过的
 * node_modules，**不含** `.next/static` 与 `public`。直接 `node .next/standalone/apps/web/server.js`
 * 起来，HTML 能出来但所有 CSS/JS 404，页面就是裸 HTML（白屏）。
 *
 * 用法：
 *   node scripts/prepare-standalone.mjs            # 拷贝（幂等，重复跑结果一致）
 *   node scripts/prepare-standalone.mjs --check    # 只检查，缺东西就退出 1
 *
 * 目录约定（monorepo）：产物在 apps/web/.next/standalone，里面保留了仓库层级，
 * 服务入口是 apps/web/.next/standalone/apps/web/server.js，静态资源要放在
 * apps/web/.next/standalone/apps/web/.next/static 与 .../apps/web/public。
 */

import { cpSync, existsSync, readdirSync, readlinkSync, rmSync, statSync, symlinkSync } from "node:fs"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { readFileSync } from "node:fs"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "..")
const APP = join(REPO, "apps", "web")
const STANDALONE_APP = join(APP, ".next", "standalone", "apps", "web")

const checkOnly = process.argv.includes("--check")

const JOBS = [
  { from: join(APP, ".next", "static"), to: join(STANDALONE_APP, ".next", "static") },
  { from: join(APP, "public"), to: join(STANDALONE_APP, "public") },
]

function fail(message) {
  console.error(`✗ ${message}`)
  process.exit(1)
}

function countFiles(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) total += countFiles(join(dir, entry.name))
    else total += 1
  }
  return total
}

if (!existsSync(join(APP, ".next", "standalone"))) {
  fail(`找不到 standalone 产物：${join(APP, ".next", "standalone")}，先跑 pnpm -F @pcn/web build`)
}

let missing = 0

for (const { from, to } of JOBS) {
  if (!existsSync(from)) fail(`源目录不存在：${from}`)
  const expected = countFiles(from)

  if (checkOnly) {
    const actual = existsSync(to) ? countFiles(to) : -1
    if (actual !== expected) {
      console.error(`✗ ${to} 缺文件：期望 ${expected}，实际 ${actual}`)
      missing += 1
    } else {
      console.log(`✓ ${to}（${actual} 个文件）`)
    }
    continue
  }

  // 幂等：先清空目标再整棵拷贝，重复跑不会叠出旧版本残留。
  rmSync(to, { recursive: true, force: true })
  cpSync(from, to, { recursive: true })
  const actual = countFiles(to)
  if (actual !== expected) fail(`拷贝后文件数不符：${to} 期望 ${expected}，实际 ${actual}`)
  if (!statSync(to).isDirectory()) fail(`目标不是目录：${to}`)
  console.log(`✓ ${to}（${actual} 个文件）`)
}

// ── 把 prisma CLI 及其依赖闭包拷进 standalone ──
// 运行镜像要能自动建表：启动时先 diff 安全闸 → db push。prisma 是 devDependency，
// standalone 按 import 裁剪不带 CLI，这里显式补进去（不新增依赖，只是拷已装的包）。
// pnpm 的 .pnpm/<名>@<版本>/node_modules/<包> 自带符号链接，整棵拷过去就完整，
// 依赖闭包要递归找（@prisma/engines → @prisma/debug/fetch-engine/get-platform …）。
const PNPM_DIR = join(REPO, "node_modules", ".pnpm")
const STANDALONE_PNPM = join(APP, ".next", "standalone", "node_modules", ".pnpm")
const PRISMA_VER = "6.19.3"

// ⛔ 跳过非运行时大包：typescript 仅作 prisma 可选 peer（编译 prisma.config.ts 用），
//   容器 entrypoint 的 migrate diff / db push 不依赖它（~24MB）。
//   注意：fast-check 是 effect / @prisma/config 运行时真依赖，绝不能跳。
const SKIP_PRISMA_PKGS = new Set(["typescript"])

function collectPrismaClosure() {
  const seen = new Set()
  const queue = [`prisma@${PRISMA_VER}_typescript@6.0.3`]
  const all = readdirSync(PNPM_DIR)
  const isSkippedDir = (dir) => {
    const pkgName = dir.startsWith("@")
      ? dir.slice(0, dir.indexOf("@", 1)).replace("+", "/")
      : dir.slice(0, dir.indexOf("@"))
    return SKIP_PRISMA_PKGS.has(pkgName)
  }
  // package.json 里的版本约束可能与 pnpm 实际装的不是同一版本（如 pkg-types 声明
  // confbox@0.2.4 但符号链接指向 0.3.2）。符号链接才是权威依赖图，两条都收。
  const addByName = (name, ver) => {
    if (SKIP_PRISMA_PKGS.has(name)) return
    const scoped = name.startsWith("@") ? name.replace("/", "+") : name
    let match = all.find((d) => d.startsWith(`${scoped}@${ver}`))
    if (!match) match = all.find((d) => d.startsWith(`${scoped}@`))
    if (match && !seen.has(match) && !isSkippedDir(match)) queue.push(match)
  }
  while (queue.length) {
    const dir = queue.shift()
    if (seen.has(dir) || isSkippedDir(dir)) continue
    seen.add(dir)
    const nm = join(PNPM_DIR, dir, "node_modules")
    if (!existsSync(nm)) continue
    // 1) 跟随本包 node_modules 里所有符号链接的真实目标（含 peer、含版本漂移）。
    //    pnpm 相对链接形如 ../../confbox@0.3.2/node_modules/confbox。
    const followLinks = (d, depth) => {
      if (depth > 4 || !existsSync(d)) return
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const full = join(d, e.name)
        if (e.isSymbolicLink()) {
          let target
          try { target = readlinkSync(full) } catch { continue }
          const abs = resolve(dirname(full), target)
          const m = abs.match(/\.pnpm[/\\]([^/\\]+)[/\\]node_modules/)
          if (m && all.includes(m[1]) && !seen.has(m[1]) && !isSkippedDir(m[1])) {
            queue.push(m[1])
          }
        } else if (e.isDirectory()) followLinks(full, depth + 1)
      }
    }
    followLinks(nm, 0)
    // 2) package.json 依赖作为补充（顶层 prisma 包没有上游链接可读时靠它起步）。
    const pjFiles = []
    const walk = (d, depth) => {
      if (depth > 2 || !existsSync(d)) return
      for (const e of readdirSync(d)) {
        const full = join(d, e)
        let st
        try { st = statSync(full) } catch { continue }
        if (e === "package.json" && st.isFile()) pjFiles.push(full)
        else if (st.isDirectory()) walk(full, depth + 1)
      }
    }
    walk(nm, 0)
    for (const pj of pjFiles) {
      let pkg
      try { pkg = JSON.parse(readFileSync(pj, "utf8")) } catch { continue }
      const deps = {
        ...(pkg.dependencies || {}),
        ...(pkg.optionalDependencies || {}),
        ...(pkg.peerDependencies || {}),
      }
      for (const [name, ver] of Object.entries(deps)) addByName(name, ver)
    }
  }
  return seen
}

// ⛔ 关键：Node 的 cpSync 递归拷贝时会把符号链接改写为「解析后的绝对路径」。
//   源里 `engines -> ../../../@prisma+engines@.../engines`（相对），拷进 standalone
//   变成 `/repo/node_modules/.pnpm/...`（CI 构建机路径）。镜像里 standalone 被 COPY 到
//   /app，/repo 不存在 ⇒ 符号链接断裂 ⇒ Cannot find module '@prisma/engines'。
//   本地验证能跑是假阳性：链接指向本地源仓库绝对路径，源还在就解析得到。
//   所以拷完必须把所有指向构建期的绝对符号链接，重写回 standalone 内部的相对路径。
function repointSymlinks() {
  const links = []
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name)
      if (e.isSymbolicLink()) links.push(full)
      else if (e.isDirectory()) walk(full)
    }
  }
  walk(STANDALONE_PNPM)
  let fixed = 0
  for (const link of links) {
    let target
    try { target = readlinkSync(link) } catch { continue }
    if (!isAbsolute(target)) continue // 相对链接本来就对，保留
    // 目标指向构建机的 <某根>/node_modules/.pnpm/...，提取 .pnpm 之后的相对段，
    // 重新指向镜像里 standalone 自己的 .pnpm（与 link 同处一个 node_modules 树）。
    const marker = "/node_modules/.pnpm/"
    const at = target.indexOf(marker)
    if (at === -1) continue
    const suffix = target.slice(at + marker.length)
    const newTarget = relative(dirname(link), join(STANDALONE_PNPM, suffix))
    rmSync(link, { force: true })
    symlinkSync(newTarget, link)
    fixed += 1
  }
  return fixed
}

// ⛔ 精简：删掉 CLI 闭包里用不到的引擎二进制，约 98MB。
//   镜像是 bookworm（openssl 3.0.x），`debian-openssl-1.1.x` 旧引擎永远用不到；
//   `libquery_engine-*.so.node` 是运行时查库用的，CLI 的 migrate diff / db push
//   只用 schema-engine，不加载 query engine（实测删后三条命令仍 exit 0）。
//   ⚠️ 只作用于 CLI 的两个包目录（@prisma/engines、prisma）——绝对不碰
//   @prisma/client/.prisma/client 里的引擎，那是网站应用运行时查库必需的。
//   schema-engine-debian-openssl-3.0.x 也保留（db push 真用）。
const SLIM_PKGS = [
  "@prisma+engines@6.19.3",
  `prisma@${PRISMA_VER}_typescript@6.0.3`,
]
function slimPrismaEngines() {
  let removed = 0
  let bytes = 0
  const walk = (d) => {
    if (!existsSync(d)) return
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name)
      if (e.isDirectory()) { walk(full); continue }
      if (!e.isFile()) continue
      const oldEngine = e.name.includes("debian-openssl-1.1.x")
      const queryEngine = e.name.startsWith("libquery_engine-") && e.name.endsWith(".so.node")
      if (!oldEngine && !queryEngine) continue
      try {
        bytes += statSync(full).size
        rmSync(full)
        removed += 1
      } catch { /* 删不掉就留着，不影响启动 */ }
    }
  }
  for (const pkg of SLIM_PKGS) walk(join(STANDALONE_PNPM, pkg))
  return { removed, bytes }
}

// ⛔ 精简 @prisma/client 运行时冗余文件（与 Dockerfile.web 口径统一，同时瘦身本地 standalone）：
//   1) @prisma/client/runtime 里的非 sqlite wasm-base64（postgres/mysql/cockroachdb/sqlserver，~43MB）；
//   2) .prisma/client 里与 libquery_engine-*.so.node 完全同内容的冗余副本 `libquery-engine`（17.5MB）
//      及 edge/wasm 专用 `query_engine_bg.wasm`（2.1MB）。
//   ⚠️ 仅当同目录确认存在 `libquery_engine-*.so.node` 时才删 `libquery-engine`，绝不误删唯一原生引擎。
function slimPrismaClient() {
  let removed = 0
  let bytes = 0
  if (!existsSync(STANDALONE_PNPM)) return { removed, bytes }
  for (const pkg of readdirSync(STANDALONE_PNPM)) {
    if (!pkg.startsWith("@prisma+client@")) continue
    const nm = join(STANDALONE_PNPM, pkg, "node_modules")
    const runtimeDir = join(nm, "@prisma", "client", "runtime")
    if (existsSync(runtimeDir)) {
      for (const e of readdirSync(runtimeDir, { withFileTypes: true })) {
        if (!e.isFile()) continue
        if (!e.name.includes("wasm-base64") || e.name.includes("sqlite")) continue
        const full = join(runtimeDir, e.name)
        try {
          bytes += statSync(full).size
          rmSync(full)
          removed += 1
        } catch { /* 删不掉就留着 */ }
      }
    }
    const generatedDir = join(nm, ".prisma", "client")
    if (existsSync(generatedDir)) {
      const entries = readdirSync(generatedDir)
      const hasNativeSo = entries.some(
        (name) => name.startsWith("libquery_engine-") && name.endsWith(".so.node")
      )
      for (const name of ["query_engine_bg.wasm", ...(hasNativeSo ? ["libquery-engine"] : [])]) {
        const full = join(generatedDir, name)
        if (!existsSync(full)) continue
        try {
          const st = statSync(full)
          if (!st.isFile()) continue
          bytes += st.size
          rmSync(full)
          removed += 1
        } catch { /* 删不掉就留着 */ }
      }
    }
  }
  return { removed, bytes }
}

// ⛔ round2 精简：删 standalone 里的 source map（*.map，仅调试用，运行时不加载）。
//   已部署镜像（sha-5f1f936）解压核对：1255 个 map / 22.3MB，effect 包占 1086 个。
//   精确匹配后缀 .map、跳过符号链接——不会碰 JS 本体或其它文件。
//   注：client 的 1.1.x 引擎在 CI 镜像里根本不存在（PRISMA_CLI_BINARY_TARGETS
//   只生成 3.0.x），本地残留的 43M 是假象，故不做那项删除。
function slimSourceMaps() {
  let maps = 0, bytes = 0
  const root = join(APP, ".next", "standalone")
  const walk = (d) => {
    if (!existsSync(d)) return
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name)
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) { walk(full); continue }
      if (!e.isFile() || !e.name.endsWith(".map")) continue
      try {
        bytes += statSync(full).size
        rmSync(full)
        maps += 1
      } catch { /* 删不掉就留着，不影响启动 */ }
    }
  }
  walk(root)
  return { maps, bytes }
}

if (!existsSync(PNPM_DIR)) {
  fail(`找不到依赖目录 ${PNPM_DIR}，先跑 pnpm install`)
}
const prismaPkgs = collectPrismaClosure()
if (checkOnly) {
  const absent = [...prismaPkgs].filter((d) => !existsSync(join(STANDALONE_PNPM, d)))
  if (absent.length) {
    console.error(`✗ standalone 缺 prisma CLI 闭包 ${absent.length} 个包，重跑 prepare-standalone`)
    missing += absent.length
  } else {
    console.log(`✓ standalone prisma CLI 闭包齐全（${prismaPkgs.size} 个包）`)
  }
} else {
  let copied = 0
  for (const d of prismaPkgs) {
    const to = join(STANDALONE_PNPM, d)
    rmSync(to, { recursive: true, force: true })
    cpSync(join(PNPM_DIR, d), to, { recursive: true })
    copied += 1
  }
  // ⛔ cpSync 把闭包包内的相对符号链接写成了构建机绝对路径，重写回相对。
  const fixed = repointSymlinks()
  // ⛔ 精简掉 CLI 用不到的引擎（旧 1.1.x + query-engine），Client 运行时引擎保留。
  const slim = slimPrismaEngines()
  // ⛔ 精简 @prisma/client 非 sqlite wasm 与重复原生引擎副本。
  const clientSlim = slimPrismaClient()
  // 顶层链接：node_modules/prisma → .pnpm/…/node_modules/prisma，供 entrypoint 调用。
  // 用相对路径，避免 again 指向构建机。
  const nm = join(APP, ".next", "standalone", "node_modules")
  for (const [link, target] of [
    [join(nm, "prisma"), join(".pnpm", `prisma@${PRISMA_VER}_typescript@6.0.3`, "node_modules", "prisma")],
  ]) {
    try { rmSync(link, { recursive: true, force: true }); symlinkSync(target, link, "dir") } catch (e) {
      fail(`建 prisma 顶层链接失败：${e.message}`)
    }
  }
  // ⛔ 删 source map（运行时不加载，纯调试文件）。
  const sm = slimSourceMaps()
  console.log(`✓ standalone prisma CLI 已就位（${copied} 个闭包包，修正 ${fixed} 个符号链接，精简 ${slim.removed} 个引擎 / ${(slim.bytes / 1048576).toFixed(1)}MB）`)
  console.log(`✓ prisma client 冗余文件已清理（${clientSlim.removed} 个 / ${(clientSlim.bytes / 1048576).toFixed(1)}MB）`)
  console.log(`✓ source map 已清理（${sm.maps} 个 / ${(sm.bytes / 1048576).toFixed(1)}MB）`)
}

// ⛔ 安全红线：standalone 产物绝不能夹带运行期数据目录（apps/web/data，含 .enc_key / app.db）。
const leakedDataDir = join(STANDALONE_APP, "data")
if (existsSync(leakedDataDir)) {
  fail(`standalone 产物包含运行期数据目录：${leakedDataDir}（含敏感密钥/数据库风险，请检查文件追踪排除配置）`)
}
for (const srcDir of ["features", "components"]) {
  const leakedSrc = join(STANDALONE_APP, srcDir)
  if (existsSync(leakedSrc)) {
    fail(`standalone 产物泄露源码目录：${leakedSrc}（请检查是否漏加 /* turbopackIgnore: true */ 或 outputFileTracingExcludes）`)
  }
}

if (missing > 0) process.exit(1)
console.log(checkOnly ? "✓ standalone 静态资源 + prisma CLI 齐全" : "✓ standalone 静态资源 + prisma CLI 已就位")
