import { readFileSync, existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const PUBLIC = path.resolve(__dirname, "../public")

function pngSize(file: string): { width: number; height: number } {
  const buf = readFileSync(path.join(PUBLIC, file))
  // PNG 签名 8 字节 + IHDR 长度(4) + 类型(4) + 宽(4) + 高(4)
  expect(buf.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

const manifest = JSON.parse(readFileSync(path.join(PUBLIC, "manifest.webmanifest"), "utf8")) as {
  id: string
  name: string
  short_name: string
  start_url: string
  scope: string
  display: string
  theme_color: string
  background_color: string
  icons: { src: string; sizes: string; type: string; purpose?: string }[]
}

describe("PWA manifest 与图标", () => {
  it("manifest 声明 standalone 安装、中文名与根作用域", () => {
    expect(manifest.id).toBe("/")
    expect(manifest.name).toBe("物资采购中心")
    expect(manifest.short_name).toBe("采购中心")
    expect(manifest.start_url).toBe("/")
    expect(manifest.scope).toBe("/")
    expect(manifest.display).toBe("standalone")
    expect(manifest.theme_color).toMatch(/^#[0-9A-Fa-f]{6}$/)
    expect(manifest.background_color).toMatch(/^#[0-9A-Fa-f]{6}$/)
  })

  it("每个 icon 文件都存在且像素尺寸与声明一致，含 192/512 的 any 与 maskable", () => {
    for (const icon of manifest.icons) {
      expect(icon.type).toBe("image/png")
      expect(icon.src.startsWith("/")).toBe(true)
      const file = icon.src.slice(1)
      expect(existsSync(path.join(PUBLIC, file))).toBe(true)
      const [w, h] = icon.sizes.split("x").map(Number)
      expect(pngSize(file)).toEqual({ width: w, height: h })
    }
    const purposes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`)
    expect(purposes).toContain("192x192:any")
    expect(purposes).toContain("512x512:any")
    expect(purposes).toContain("192x192:maskable")
    expect(purposes).toContain("512x512:maskable")
  })

  it("iOS 用的 180 图标（浅色/深色）存在且是 180x180", () => {
    expect(pngSize("icon-180.png")).toEqual({ width: 180, height: 180 })
    expect(pngSize("icon-180-dark.png")).toEqual({ width: 180, height: 180 })
  })
})

describe("Service Worker 脚本", () => {
  const sw = readFileSync(path.join(PUBLIC, "service-worker.js"), "utf8")

  it("版本随 /api/health 的部署 SHA 走，并有 skipWaiting/claim", () => {
    expect(sw).toContain("/api/health")
    expect(sw).toContain("skipWaiting")
    expect(sw).toContain("clients.claim")
    expect(sw).toContain("BASE_CACHE")
  })

  it("不拦接口与 Next RSC 请求，不缓存 no-store 响应", () => {
    expect(sw).toContain('url.pathname.startsWith("/api/")')
    expect(sw).toContain('request.headers.get("rsc") === "1"')
    expect(sw).toContain("no-store")
    expect(sw).toContain("_rsc")
  })
})
