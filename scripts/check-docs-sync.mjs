#!/usr/bin/env node
/**
 * 文档同步提醒 —— 只提醒，永不失败。
 *
 * 为什么有它：app shell、手机端规矩、截图验收方式这些都写进 docs/app-shell.md
 * 与 AGENTS.md 了，但改代码时最容易忘。CI 里跑一次，忘了就在 job 页面上挂一条
 * warning（顺带一行注释），不拦合并；要不要补文档由人判断。
 *
 * 命中「外壳/手机端/验收相关」的代码路径，却一个文档都没动 → warning。
 * 文档路径是 AGENTS.md 或 docs/ 下任意文件。
 *
 * 退出码恒为 0。拿不到可信 base 时打印「跳过」，同样退出 0。
 *
 * 用法：
 *   node scripts/check-docs-sync.mjs                 # 自动推断 base
 *   node scripts/check-docs-sync.mjs --base <sha>    # 指定 base
 *   DOCS_SYNC_BASE=<sha> node scripts/check-docs-sync.mjs
 *
 * 本地试：在任意 git 仓库里跑，可加 --base HEAD~1。
 */
import { execFileSync } from "node:child_process"

/** 改了这些，文档大概率要跟着改。 */
const WATCHED = [
  "apps/web/components/app-shell/",
  "apps/web/hooks/use-scroll-restore.ts",
  "apps/web/app/globals.css",
  "apps/web/features/budgets/",
  "apps/web/app/layout.tsx",
]

/** 动了这些就算同步过文档。
 *  仓库里实际被跟踪的文档是 README.md / CHANGELOG.md 等；
 *  AGENTS.md 与 docs/ 只在部分机器本地存在（见 .git/info/exclude），
 *  仍保留在清单里，谁提交了它们也算数。 */
const DOC_PATHS = ["AGENTS.md", "docs/", "README.md", "CHANGELOG.md",
  ".github/pull_request_template.md"]

function git(args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim()
}

function gitQuiet(args) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
  } catch {
    return null
  }
}

/** 任意 ref（HEAD~1、origin/main、完整/短 sha）能解析成 commit 才算数。 */
function refExists(ref) {
  if (!ref) return false
  // 新分支上 CI 给的 before 是全 0 的 sha，那不是一次提交。
  if (/^0+$/.test(ref)) return false
  try {
    execFileSync("git", ["cat-file", "-e", `${ref}^{commit}`], {
      stdio: "ignore",
    })
    return true
  } catch {
    return false
  }
}

function baseFromArgs(argv) {
  const index = argv.indexOf("--base")
  if (index !== -1 && argv[index + 1]) return argv[index + 1]
  const inline = argv.find((arg) => arg.startsWith("--base="))
  if (inline) return inline.slice("--base=".length)
  return process.env.DOCS_SYNC_BASE || ""
}

/** 手头能拿到的 base，从最可信的往下退。 */
function resolveBase() {
  const given = baseFromArgs(process.argv.slice(2)).trim()
  if (given && refExists(given)) return { sha: given, how: "--base / DOCS_SYNC_BASE" }

  // 没给（或给了个 CI 拿不到的 sha，如新分支的 000…0），就退回本地的 origin/main。
  const mergeBase = gitQuiet(["merge-base", "HEAD", "origin/main"])
  if (mergeBase && refExists(mergeBase)) {
    return { sha: mergeBase, how: "git merge-base HEAD origin/main" }
  }
  return null
}

function changedFiles(base) {
  const range = `${base}...HEAD`
  const out = gitQuiet(["diff", "--name-only", "--diff-filter=ACMRTUXB", range])
  if (out === null) return null
  return out ? out.split("\n").filter(Boolean) : []
}

function matches(file, prefixes) {
  return prefixes.some((prefix) =>
    prefix.endsWith("/") ? file.startsWith(prefix) : file === prefix
  )
}

function skip(reason) {
  console.log(`[docs-sync] 无法判定 diff，跳过文档检查：${reason}`)
  process.exit(0)
}

const base = resolveBase()
if (!base) skip("拿不到 base（非 PR、且没有 origin/main 可参照）")

const files = changedFiles(base.sha)
if (files === null) skip(`git diff ${base.sha}...HEAD 执行失败`)
if (files.length === 0) {
  console.log(`[docs-sync] 相对 ${base.sha.slice(0, 7)} 无改动，跳过文档检查。`)
  process.exit(0)
}

const codeHits = files.filter((file) => matches(file, WATCHED))
const docHits = files.filter((file) => matches(file, DOC_PATHS))

if (docHits.length > 0) {
  console.log(
    `[docs-sync] 文档已同步（${docHits.map((f) => f).join("、")}），相对 ${base.sha.slice(0, 7)} 检查通过。`
  )
  process.exit(0)
}

if (codeHits.length === 0) {
  console.log("[docs-sync] 未触及外壳/手机端相关路径，无需更新文档。")
  process.exit(0)
}

// 只提醒，不改退出码。GitHub Actions 会把 ::warning:: 那行渲染成 job 上的黄色提示。
const hint =
  "这次改了外壳/手机端相关代码，但 README/CHANGELOG 与 AGENTS.md / docs/ 都没有改动。" +
  " 如果行为、规矩或验收方式变了，请补 docs/app-shell.md / AGENTS.md；确实不需要就忽略本条。"
console.log("")
console.log("================ 文档同步提醒 ================")
console.log(hint)
console.log("")
console.log("命中的路径：")
for (const file of codeHits) console.log(`  - ${file}`)
console.log("=============================================")
console.log("")
console.log(`::warning title=文档可能未同步::${hint}`)
process.exit(0)
