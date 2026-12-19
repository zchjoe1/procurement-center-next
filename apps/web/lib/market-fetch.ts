/**
 * 行情抓取：三个外部源，移植自老项目 lib/market-futures.js（2026-12-03）。
 *
 *   东财 push2his   期货：螺纹钢主连 / 焦炭主连 / 铁矿石主连，日 K 含历史（回填 14 日走势）
 *   长江有色 ccmn    有色现货：1#铜 / A00铝 / 1#镍 / 1#铬（业务叫「金属铬」）
 *   钢之家 steelhome 钢铁原料：Q235 方坯均价 / 青岛港 60.8%PB 粉
 *
 * 三条源都按「拿不到就跳过、不编数」处理：单个源失败不影响另外两个，
 * 调用方用 Promise.allSettled 汇总。
 *
 * ⛔ 长江有色严格校验 UA：桌面 UA 直接 404（老项目 2026-09-05 因此静默停摆 13 天），
 *    必须用 iPhone UA；`/sxsj/` 现在 301 到 m.ccmn.cn 首页，fetch 默认跟随重定向。
 */

const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
const UA_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15"

export type QuoteCategory = "有色现货" | "钢铁原料" | "期货行情" | "库存速览"

export type QuotePoint = {
  /** 业务日 YYYY-MM-DD（中国时区） */
  quoteDate: string
  category: QuoteCategory
  name: string
  code: string
  spec: string
  price: number
  prevPrice: number
  changePct: number
  unit: string
  source: string
}

/** 带超时的 GET。行情源不稳时原生 fetch 会一直等 TCP 超时，卡住整轮调度。 */
async function fetchText(url: string, ms: number, ua: string) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, {
      headers: {
        "User-Agent": ua,
        // ⛔ 东财必须有 Accept：不带这个头时 Node 的 fetch 直接 UND_ERR_SOCKET
        //    （curl 走代理看不出来，只在 Node 直连时复现）。
        Accept: "*/*",
        "Accept-Language": "zh-CN,zh;q=0.9",
      },
      signal: ctrl.signal,
      redirect: "follow",
    })
  } finally {
    clearTimeout(timer)
  }
}

/** 中国的今天（不读本机时区，容器 TZ 是 Asia/Shanghai 也不受它影响）。 */
export function todayCN(): string {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

/** 期货涨跌幅的合理性上限（%）。商品板幅一般 ±6~10%，超过 15% 只可能是上游字段错位。 */
export const MAX_SANE_PCT = 15

/**
 * 由东财日 K 的一行推出「昨结算价 + 涨跌幅」。
 *
 * ⛔ 2026-11-22：东财偶发把 f59/f60 一起返回坏值（铁矿石曾给 -92.31%），
 *    旧逻辑直接 close - chg，昨结算被算成 8445 并入库。判据任一不成立即视为异常：
 *    |涨跌幅| ≤ 15%、|涨跌额| ≤ 价格的一半；异常时退回前一交易日收盘重算，
 *    没有前一日可依就返回 null（宁可缺一天，不入假数）。
 */
export function resolveFuturesQuote(
  row: { close: number; pct: number; chg: number },
  prevClose: number
): { prevSettle: number; pct: number; suspect: boolean } | null {
  if (!Number.isFinite(row.close) || row.close <= 0) return null
  const pctOk = Number.isFinite(row.pct) && Math.abs(row.pct) <= MAX_SANE_PCT
  const chgOk = Number.isFinite(row.chg) && Math.abs(row.chg) <= Math.abs(row.close) * 0.5
  if (pctOk && chgOk) {
    return { prevSettle: row.close - row.chg, pct: row.pct, suspect: false }
  }
  if (!Number.isFinite(prevClose) || prevClose <= 0) return null
  const pct = ((row.close - prevClose) / prevClose) * 100
  return {
    prevSettle: prevClose,
    pct: Math.round(pct * 100) / 100,
    suspect: true,
  }
}

/** 东财日 K：三个品种，各自整段历史（用于 14 日走势）。 */
export async function fetchFuturesQuotes(): Promise<QuotePoint[]> {
  const list = [
    { secid: "113.rbm", code: "RB0", name: "螺纹钢主连" },
    { secid: "114.jm", code: "J0", name: "焦炭主连" },
    { secid: "114.im", code: "I0", name: "铁矿石主连" },
  ] as const

  const out: QuotePoint[] = []
  for (const item of list) {
    const url =
      "https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=" +
      item.secid +
      "&fields1=f1&fields2=f51,f52,f53,f54,f55,f59,f60&klt=101&fqt=0&beg=20260101&end=20500101"
    const res = await fetchText(url, 12_000, UA_DESKTOP)
    if (!res.ok) throw new Error(`东财 ${item.name} 返回 ${res.status}`)
    const json = (await res.json()) as {
      data?: { klines?: string[] }
    }
    const klines = json.data?.klines ?? []
    if (!klines.length) continue

    // fields2 顺序即列序：f51 日期 f52 开 f53 收 f54 高 f55 低 f59 涨跌幅 f60 涨跌额
    const hist = klines.map((line) => {
      const p = line.split(",")
      return {
        date: p[0],
        open: Number(p[1]),
        close: Number(p[2]),
        high: Number(p[3]),
        low: Number(p[4]),
        pct: Number(p[5]),
        chg: Number(p[6]),
      }
    })

    for (let i = 0; i < hist.length; i += 1) {
      const h = hist[i]
      const prevClose = i > 0 ? hist[i - 1].close : Number.NaN
      const resolved = resolveFuturesQuote(h, prevClose)
      if (!resolved) continue
      out.push({
        quoteDate: h.date,
        category: "期货行情",
        name: item.name,
        code: item.code,
        spec: "",
        price: h.close,
        prevPrice: resolved.prevSettle,
        changePct: resolved.pct,
        unit: "元/吨",
        source: "eastmoney",
      })
    }
  }
  return out
}

/**
 * 长江有色：只取四个有色品种（精确匹配，排除升贴水/不含税/废旧）。
 * 页面同名品种会出现多次（均价行 + 各市场行），只取首次出现的均价行。
 */
export async function fetchNonferrousQuotes(): Promise<QuotePoint[]> {
  const res = await fetchText("https://www.ccmn.cn/sxsj/", 12_000, UA_IPHONE)
  if (!res.ok) throw new Error(`长江有色返回 ${res.status}`)
  const html = await res.text()

  const keep = /^(1#铜|A00铝|1#镍|1#铬)$/
  const rowRe =
    /<p>([^<]+)<\/p>\s*<p>([\d,]+)—([\d,]+)<\/p>\s*<p>([\d,]+)<\/p>\s*<p[^>]*>([+-]?[\d,]+)<\/p>/g
  const num = (s: string) => Number(s.replace(/,/g, ""))

  const out: QuotePoint[] = []
  const seen = new Set<string>()
  const date = todayCN()
  let m: RegExpExecArray | null
  while ((m = rowRe.exec(html))) {
    const raw = m[1].trim()
    if (!keep.test(raw) || seen.has(raw)) continue
    seen.add(raw)

    const price = num(m[4])
    const change = num(m[5])
    if (!Number.isFinite(price) || price <= 0) continue
    // 页面原名 1#铬 → 业务叫法「金属铬」，与老项目一致
    const name = raw === "1#铬" ? "金属铬" : raw
    const prevPrice = price - change
    out.push({
      quoteDate: date,
      category: "有色现货",
      name,
      code: "",
      spec: `区间 ${num(m[2])}—${num(m[3])}`,
      price,
      prevPrice,
      changePct: prevPrice > 0 ? (change / prevPrice) * 100 : 0,
      unit: "元/吨",
      source: "ccmn",
    })
  }
  return out
}

/**
 * 钢之家现货报价页：Q235 方坯均价 + 青岛港 60.8% PB 粉。
 *
 * 页面报价行的日期只写「N日」（不带年月），按当前月反推；解析出的日子比今天还大，
 * 说明是上个月的报价，回退一个月。全程用 UTC 构造纯日期，不读本机时区
 * （老项目 2026-11-21 在月末踩过：本地时区叠加两次，日期落进未来月份）。
 */
export function dateFromDayNum(day: number): string {
  const [ty, tm, td] = todayCN().split("-").map(Number)
  const mk = (year: number, month: number) => new Date(Date.UTC(year, month - 1, day))
  let d = mk(ty, tm)
  if (day > td) d = mk(ty, tm - 1)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
}

/** 纯解析（不联网），便于用固定片段做单测：页面一改结构，测试先红而不是线上静默停更。
 *
 * 五品种全部按单元格定位，不按整行文本猜 —— 钢之家会调城市顺序/改 colspan，
 * 写死下标会静默取到隔壁城。来源：老项目 lib/market-futures.js 的四段解析。
 */
export function parseSteelHome(html: string): QuotePoint[] {
  const out: QuotePoint[] = []
  const cellsOf = (tr: string) =>
    (tr.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g) ?? [])
      .map((cell) => cell.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
      .filter((text) => text !== "")
  const numOf = (text: string | undefined) => Number(String(text ?? "").replace(/[^\d.]/g, ""))
  const dayOf = (text: string | undefined) => {
    const m = String(text ?? "").match(/(\d+)日/)
    return m ? dateFromDayNum(Number(m[1])) : ""
  }
  const push = (item: Omit<QuotePoint, "category" | "unit" | "prevPrice" | "changePct" | "source">) => {
    if (!Number.isFinite(item.price) || item.price <= 0 || !item.quoteDate) return
    out.push({
      ...item,
      category: "钢铁原料",
      prevPrice: 0,
      changePct: 0,
      unit: "元/吨",
      source: "steelhome",
    })
  }

  const trs = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []

  // 1) 钢坯：整行形如「Q235 方坯 3日 2957 2950 … 2964」，最后一个数是均价
  for (const tr of trs) {
    const text = tr.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    const m = text.match(/^(Q235\s*方坯)[^ ]* (\d+)日 ([\d ]+)$/)
    if (!m) continue
    const nums = m[3].trim().split(/\s+/).map(Number).filter((n) => Number.isFinite(n))
    if (!nums.length) continue
    push({
      quoteDate: dateFromDayNum(Number(m[2])),
      name: "钢坯",
      code: "",
      spec: "Q235 方坯 均价",
      price: nums[nums.length - 1],
    })
    break
  }

  // 2) 铁矿石：表头含「60.8%PB粉」出现三次（外盘/青岛港/天津港），取第二次 = 青岛港
  {
    const start = html.indexOf("国内进口铁矿石现货报价")
    if (start > 0) {
      const rows = (html.slice(start, start + 8000).match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? [])
      let header: string[] | null = null
      for (let i = 0; i < rows.length; i += 1) {
        const cells = cellsOf(rows[i])
        if (cells[0] === "日期" && cells.includes("60.8%PB粉") && rows[i + 1]) {
          header = cells
          const data = cellsOf(rows[i + 1])
          let column = -1
          let seen = 0
          for (let c = 0; c < header.length; c += 1) {
            if (header[c] === "60.8%PB粉") {
              seen += 1
              if (seen === 2) {
                column = c
                break
              }
            }
          }
          if (column >= 0) {
            push({
              quoteDate: dayOf(data[0]),
              name: "铁矿石",
              code: "",
              spec: "青岛港 60.8%PB粉",
              price: numOf(data[column]),
            })
          }
          break
        }
      }
    }
  }

  // 3) 螺纹钢：建材表「品种 日期 上海 … 天津 … 成都 … 均价」，按城市名找列
  {
    let header: string[] | null = null
    for (const tr of trs) {
      const cells = cellsOf(tr)
      if (cells[0] === "品种" && cells[1] === "日期") {
        header = cells
        continue
      }
      if (!header || !/^盘螺\s*8mm/i.test(cells[0] ?? "")) continue
      const picks = [
        { city: "天津", name: "螺纹钢(天津)", spec: "盘螺 HRB400E 8mm" },
        { city: "成都", name: "螺纹钢(成都)", spec: "盘螺 HRB400 8mm" },
      ] as const
      for (const pick of picks) {
        const column = header.indexOf(pick.city)
        if (column <= 0) continue
        push({
          quoteDate: dayOf(cells[1]),
          name: pick.name,
          code: "",
          spec: pick.spec,
          price: numOf(cells[column]),
        })
      }
      break
    }
  }

  // 4) 焦炭：准一级冶金焦 · 唐山。表头两行（产品组带 colspan + 产地），按 colspan 推范围
  {
    const start = html.indexOf("冶金焦与冶金煤现货价格")
    if (start > 0) {
      const rows = (html.slice(start, start + 6000).match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? [])
      let groupCell: string | null = null
      let markets: string[] | null = null
      for (const tr of rows) {
        const raw = tr.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) ?? []
        const cells = raw.map((c) => c.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
        if (cells[0] === "准一级冶金焦") {
          groupCell = raw[0] ?? ""
          continue
        }
        if (cells[0] === "产地") {
          markets = cells.slice(1)
          continue
        }
        if (!groupCell || !markets) continue
        const day = (cells[0] ?? "").match(/^(\d+)日$/)
        if (!day) continue
        const span = Number((groupCell.match(/colspan="?(\d+)/i) ?? [])[1] ?? "1")
        const scope = markets.slice(0, Math.max(0, span - 1))
        const index = scope.indexOf("唐山")
        if (index >= 0) {
          push({
            quoteDate: dateFromDayNum(Number(day[1])),
            name: "焦炭",
            code: "",
            spec: "准一级冶金焦 唐山",
            price: numOf(cells[index + 1]),
          })
        }
        break
      }
    }
  }

  return out
}

export async function fetchSteelHomeQuotes(): Promise<QuotePoint[]> {
  const res = await fetchText("https://www.steelhome.com/xhbj.html", 15_000, UA_DESKTOP)
  if (!res.ok) throw new Error(`钢之家返回 ${res.status}`)
  return parseSteelHome(await res.text())
}
