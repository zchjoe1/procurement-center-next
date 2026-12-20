"use client"

import { type QuoteGroupSummary, type QuoteRow } from "./quote-data"
import { buildGroups, directionOf, groupKeyOf, inventoryRunway } from "./quote-data"
import { Area, AreaChart, YAxis } from "recharts"

/**
 * 日报导出的图片版式（390 逻辑宽，导出按 3x 放大成 1170 宽）。
 *
 * 版式照老项目 public/js/views/reports.js 的 buildReportImage + reports-daily-export-tpl.js
 * **完整对齐**，不做删减：
 *   英文徽章 → 中文大标题 → 日期胶囊 → 四板块玻璃卡 → 五列表
 *   （品名·今日·昨日·涨跌·趋势图）→ 库存的增减/可用天数与合计行 → 更新时间/报送部门。
 *
 * 在老项目基础上只做加法，三处：
 *   ① 顶部总览条（涨跌家数 + 均值），老项目没有，领导不必逐行读；
 *   ② 「N 项待补昨日」，把「没昨日价」和「持平」分开，避免误读成没涨没跌；
 *   ③ 空板块写「本期无数据」，不留白。
 *
 * ⛔ 内联样式、不用 Tailwind：截图前要拿到确定值，class 一旦依赖主题变量
 *    或容器查询，导出结果就可能和预期不一致（老项目也踩过 var() 不被识别）。
 */

const C = {
  pageBg: "linear-gradient(160deg, #080b14 0%, #111827 42%, #0a0e1a 100%)",
  cardBg: "rgba(255,255,255,0.038)",
  cardBorder: "rgba(255,255,255,0.085)",
  innerLine: "rgba(255,255,255,0.06)",
  title: "#f1f5f9",
  sub: "#94a3b8",
  muted: "#64748b",
  accent: "#38bdf8",
  up: "#f87171",
  upBg: "rgba(239,68,68,0.14)",
  upBorder: "rgba(239,68,68,0.3)",
  down: "#5FBF5F",
  downBg: "rgba(95,191,95,0.13)",
  downBorder: "rgba(95,191,95,0.3)",
  flat: "#94a3b8",
  flatBg: "rgba(148,163,184,0.10)",
  flatBorder: "rgba(148,163,184,0.18)",
  total: "#f59e0b",
} as const

/** 板块色点：老项目 tpl-dot-ys / gt / qh / kc 四个色，原样沿用。 */
const DOT: Record<string, string> = {
  spot: "#f59e0b",
  steel: "#6366f1",
  fut: "#5FBF5F",
  inv: "#a78bfa",
}

/** 图片节点 id：导出时用它取 DOM。 */
export const QUOTE_IMAGE_ID = "daily-quote-image"

/**
 * 传给 html-to-image `includeStyleProperties` 的白名单（按用途分组，空白分隔）。
 *
 * 不传时库默认把 getComputedStyle 枚举出的 373 个属性逐个写进克隆节点（Chrome 的
 * computedStyle.cssText 为空，走不到整段复制），序列化出的 SVG 约 2.77MB；只留图版
 * 实际会用到的属性后约 0.92MB（-67%）。逻辑属性（block-size / border-block-* /
 * padding-inline-* 等）都有对应的物理长写属性在上面，所以不必重复列。
 * ⚠️ 浏览器若让 computedStyle.cssText 有值（如 Firefox、部分带注入的定制环境），
 *    html-to-image 会直接整段复制而忽略本白名单——结果不变，只是体积不会变小。
 * ⚠️ 给图版加新样式时，用了不在清单里的属性要补进来，否则导出图里该样式会丢。
 */
export const QUOTE_IMAGE_STYLE_PROPERTIES = [
  // 盒模型与布局
  "display position top right bottom left z-index box-sizing width min-width max-width height min-height max-height",
  "margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left",
  "overflow-x overflow-y vertical-align visibility opacity transform transform-origin",
  // 弹性布局
  "flex-direction flex-wrap flex-grow flex-shrink flex-basis align-items align-content align-self",
  "justify-content justify-items justify-self gap row-gap column-gap order",
  // 文字与字体
  "color -webkit-text-fill-color font-family font-size font-weight font-style font-variant font-variant-numeric",
  "font-stretch line-height letter-spacing text-align text-decoration-line text-decoration-color text-decoration-style",
  "text-indent text-overflow text-shadow text-transform text-wrap-mode text-wrap-style white-space word-break",
  "word-spacing overflow-wrap unicode-bidi font-feature-settings font-kerning -webkit-font-smoothing",
  // 边框、圆角、背景、阴影
  "border-top-width border-top-style border-top-color border-right-width border-right-style border-right-color",
  "border-bottom-width border-bottom-style border-bottom-color border-left-width border-left-style border-left-color",
  "border-top-left-radius border-top-right-radius border-bottom-right-radius border-bottom-left-radius",
  "background-color background-image background-position-x background-position-y background-size background-repeat",
  "background-clip background-origin box-shadow outline-color outline-style outline-width outline-offset",
  // 表格
  "border-collapse border-spacing table-layout caption-side empty-cells list-style-type list-style-position",
  // SVG / 图表
  "fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset",
  "stroke-linecap stroke-linejoin stroke-miterlimit stop-color stop-opacity paint-order clip-rule clip-path",
  "shape-rendering text-anchor alignment-baseline dominant-baseline",
]
  .join(" ")
  .split(" ")

function number(value: number, whole = false) {
  return value.toLocaleString("zh-CN", {
    maximumFractionDigits: whole ? 0 : 1,
  })
}

function pctText(value: number) {
  if (Math.abs(value) < 0.005) return "0.00%"
  return `${value > 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}%`
}

/** 中文日期：老项目用「2026年12月3日」。 */
function dateCN(value: string) {
  const parts = value.split("-")
  if (parts.length !== 3) return value || "—"
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`
}

function toneOf(delta: number) {
  const dir = directionOf(delta)
  if (dir === "up")
    return { color: C.up, background: C.upBg, border: `1px solid ${C.upBorder}` }
  if (dir === "down")
    return { color: C.down, background: C.downBg, border: `1px solid ${C.downBorder}` }
  return { color: C.flat, background: C.flatBg, border: `1px solid ${C.flatBorder}` }
}

/**
 * 涨跌 pill：▲/▼ 三角 + 淡底，同老项目 tpl-change。
 *
 * ⛔ 方向由调用方给，不在这里用 directionOf：那个阈值是给「涨跌额」定的
 *    （>0.5 元/吨才算涨），拿去判「涨跌幅」会把 −0.13% 判成持平。
 *    老项目对涨跌幅单用 Math.abs(cp) < 0.005。
 */
function ChangePill({
  dir,
  amount,
  text,
}: {
  dir: "up" | "down" | "flat"
  amount: number
  text: string
}) {
  const tone = toneOf(amount)
  const mark = dir === "up" ? "▲" : dir === "down" ? "▼" : ""
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        minWidth: 52,
        padding: "2px 5px",
        borderRadius: 5,
        fontSize: 11,
        lineHeight: 1.2,
        fontVariantNumeric: "tabular-nums",
        color: tone.color,
        background: dir === "flat" ? "transparent" : tone.background,
        border: tone.border,
      }}
    >
      {mark ? <span style={{ fontSize: 8 }}>{mark}</span> : null}
      {text}
    </span>
  )
}

/**
 * 迷你走势（Recharts AreaChart，固定宽高，不用 ResponsiveContainer——离屏节点没有布局尺寸）。
 * 用 linear 而非 monotone：与老项目导出图的折线逐点一致；不动画，避免截图截到中间态。
 * 色值仍走图版自己的深色调色板（不跟站点主题），html-to-image 能直接截。
 */
function Spark({
  values,
  width = 50,
  height = 19,
}: {
  values: number[]
  width?: number
  height?: number
}) {
  const data = values
    .filter((v) => Number.isFinite(v) && v > 0)
    .map((v, i) => ({ i, v }))
  if (data.length < 2) {
    return <span style={{ fontSize: 9, color: C.muted }}>—</span>
  }
  return (
    <AreaChart
      width={width}
      height={height}
      data={data}
      margin={{ top: 2, right: 0, bottom: 2, left: 0 }}
    >
      <YAxis hide domain={["dataMin", "dataMax"]} />
      <Area
        type="linear"
        dataKey="v"
        stroke={C.accent}
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={C.accent}
        fillOpacity={0.18}
        dot={false}
        activeDot={false}
        isAnimationActive={false}
      />
    </AreaChart>
  )
}

export function QuoteImage({
  rows,
  quoteDate,
}: {
  rows: QuoteRow[]
  quoteDate: string
}) {
  const groups = buildGroups(rows)

  // 只统计「有昨日价」的行：没昨日价时 delta=0，若按 directionOf 归成「平」，
  // 钢铁 5 项会被读成「持平 5 项」——那是没数据，不是没涨跌。
  const movable = rows.filter((row) => row.hasPrev)
  const total = {
    up: movable.filter((row) => directionOf(row.delta) === "up").length,
    down: movable.filter((row) => directionOf(row.delta) === "down").length,
    flat: movable.filter((row) => directionOf(row.delta) === "flat").length,
  }
  const pending = rows.length - movable.length
  const quoted = rows.filter((row) => row.hasPrev && row.trend.length > 0)
  const avgPct = quoted.length
    ? quoted.reduce((sum, row) => sum + row.pct, 0) / quoted.length
    : 0
  const staleDates = [
    ...new Set(rows.filter((row) => row.stale).map((row) => row.quoteDate)),
  ]

  return (
    <article
      id={QUOTE_IMAGE_ID}
      aria-hidden="true"
      style={{
        width: 390,
        boxSizing: "border-box",
        padding: "16px 11px 14px",
        background: C.pageBg,
        fontFamily:
          '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif',
        color: C.title,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      {/* ── 头部：英文徽章 + 中文标题 + 日期胶囊（同老项目） ── */}
      <header
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 7,
          paddingBottom: 2,
        }}
      >
        <span
          style={{
            fontSize: 9,
            letterSpacing: 2,
            color: "#7dd3fc",
            background: "rgba(56,189,248,0.09)",
            border: "1px solid rgba(56,189,248,0.28)",
            borderRadius: 12,
            padding: "3px 12px",
          }}
        >
          DAILY PROCUREMENT REPORT
        </span>
        <div style={{ fontSize: 20, lineHeight: 1.25, letterSpacing: 0.6 }}>
          物资采购中心 · 每日行情日报
        </div>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "3px 11px",
            borderRadius: 12,
            background: "rgba(255,255,255,0.06)",
            border: `1px solid ${C.cardBorder}`,
            fontSize: 10.5,
            color: C.sub,
          }}
        >
          <span
            style={{ width: 5, height: 5, borderRadius: 3, background: C.down }}
          />
          <span>{dateCN(quoteDate)}</span>
          <span style={{ width: 5, height: 5, borderRadius: 3, background: C.muted }} />
          <span>实时报价</span>
        </div>

        {/* ① 总览条：老项目没有，加它是为了让领导不逐行读也能拿到结论 */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            marginTop: 3,
            padding: "6px 9px",
            background: C.cardBg,
            border: `1px solid ${C.cardBorder}`,
            borderRadius: 8,
            fontSize: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 9 }}>
            <span style={{ color: C.up }}>{total.up} 涨</span>
            <span style={{ color: C.down }}>{total.down} 跌</span>
            <span style={{ color: C.flat }}>{total.flat} 平</span>
            {/* ② 「待补」与「持平」分开，不混为一谈 */}
            {pending > 0 ? (
              <span style={{ fontSize: 9, color: C.muted }}>
                {pending} 项待补昨日
              </span>
            ) : null}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 3 }}>
            <span style={{ fontSize: 9, color: C.muted }}>均</span>
            <span
              style={{
                fontSize: 12,
                color: avgPct > 0 ? C.up : avgPct < 0 ? C.down : C.flat,
              }}
            >
              {pctText(avgPct)}
            </span>
          </div>
        </div>
      </header>

      {groups.map((group) => (
        <Section key={group.key} group={group} rows={rows} />
      ))}

      {/* ── 页脚：更新时间 + 报送部门（同老项目） ── */}
      <footer
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 2,
          paddingTop: 7,
          borderTop: `1px solid ${C.innerLine}`,
          fontSize: 9,
          color: C.muted,
        }}
      >
        <div>
          更新时间：{quoteDate || "—"}
          {staleDates.length ? ` · 部分品种停在 ${staleDates.join("、")}` : ""}
        </div>
        <div style={{ color: C.sub }}>报送部门：物资采购中心</div>
      </footer>
    </article>
  )
}

function Section({
  group,
  rows,
}: {
  group: QuoteGroupSummary
  rows: QuoteRow[]
}) {
  const own = rows.filter((row) => groupKeyOf(row) === group.key)
  const isInv = group.key === "inv"
  const isFut = group.key === "fut"
  const hasPrev = own.some((row) => row.hasPrev)

  // 库存：合计=库存+在途；可用天数按纯库存算（不含在途）。
  // 分母口径与网页结论卡共用 inventoryRunway，避免两处算出两个天数。
  const invTotal = own.reduce((sum, row) => sum + row.price, 0)
  const invPrev = own.reduce((sum, row) => sum + row.prev, 0)
  const invRunway = inventoryRunway(own)

  // 列头按板块变：期货看涨跌幅，库存看增减，其余看涨跌额（同老项目三套表头）
  const changeHeader = isInv ? "增减" : isFut ? "涨跌幅" : "涨跌额"
  const lastHeader = isInv ? "可用天数" : "趋势图"

  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        background: C.cardBg,
        border: `1px solid ${C.cardBorder}`,
        borderRadius: 11,
        overflow: "hidden",
      }}
    >
      {/* 板块标题：色点 + 名称 + 单位 +（均值 / 暂无昨日价） */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "7px 9px 5px",
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            background: DOT[group.key],
            flexShrink: 0,
          }}
        />
        <span style={{ fontSize: 12.5, color: C.title }}>{group.label}</span>
        <span style={{ fontSize: 9, color: C.muted }}>{group.unit}</span>
        <span style={{ flex: 1 }} />
        {group.count === 0 ? null : hasPrev ? (
          <span
            style={{
              fontSize: 9,
              color:
                group.avgPct > 0 ? C.up : group.avgPct < 0 ? C.down : C.muted,
            }}
          >
            均 {pctText(group.avgPct)}
          </span>
        ) : (
          <span style={{ fontSize: 9, color: C.muted }}>暂无昨日价</span>
        )}
      </div>

      {own.length === 0 ? (
        <div
          style={{
            padding: "9px 0 11px",
            textAlign: "center",
            fontSize: 10.5,
            color: C.muted,
          }}
        >
          本期无数据
        </div>
      ) : (
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
          }}
        >
          <colgroup>
            {/* 30/17/16/19/18：老项目 32/16/16/18/18，品名让 2% 给涨跌 pill */}
            <col style={{ width: "30%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "16%" }} />
            <col style={{ width: "19%" }} />
            <col style={{ width: "18%" }} />
          </colgroup>
          <thead>
            <tr>
              {["品名", "今日", "昨日", changeHeader, lastHeader].map(
                (label, index) => (
                  <th
                    key={label}
                    style={{
                      padding: "3px 5px 5px",
                      fontSize: 9,
                      letterSpacing: 0.3,
                      color: C.muted,
                      textAlign:
                        index === 0 ? "left" : index === 4 ? "center" : "right",
                      borderBottom: `1px solid ${C.innerLine}`,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {label}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {own.map((row) => {
              const whole = row.unit === "吨"
              const isTransit = /在途|未发/.test(row.name)
              // 涨跌格：现货/钢铁看额，期货看百分比，库存看吨数增减
              const changeValue = isFut ? row.pct : row.delta
              // 涨跌幅用 0.005 的阈值、涨跌额用 0.5（两套口径，同老项目）
              const changeDir: "up" | "down" | "flat" = isFut
                ? Math.abs(row.pct) < 0.005
                  ? "flat"
                  : row.pct > 0
                    ? "up"
                    : "down"
                : directionOf(row.delta)
              // 平盘写「—」：写 0 会被当成「涨跌为零的报价」，老项目也是「—」
              const changeText =
                changeDir === "flat"
                  ? "—"
                  : isFut
                    ? // 三角已表方向，数值取绝对值（老项目 chgBadge 同写法），
                      // 否则会出现「▼ −0.13%」这种双重负号
                      `${Math.abs(row.pct).toFixed(2)}%`
                    : number(Math.abs(row.delta), whole)
              return (
                <tr key={row.name}>
                  <td
                    style={{
                      padding: "6px",
                      borderBottom: `1px solid ${C.innerLine}`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      {/* 品名前蓝点：老项目每行都有，用于串行读数 */}
                      <span
                        style={{
                          width: 4,
                          height: 4,
                          borderRadius: 2,
                          background: "#60a5fa",
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          fontSize: 12,
                          color: row.stale ? C.sub : C.title,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {row.name}
                      </span>
                    </div>
                  </td>
                  <td
                    style={{
                      padding: "5px",
                      fontSize: 13.5,
                      fontVariantNumeric: "tabular-nums",
                      textAlign: "right",
                      borderBottom: `1px solid ${C.innerLine}`,
                      whiteSpace: "nowrap",
                      color: row.stale ? C.sub : C.title,
                    }}
                  >
                    {number(row.price, whole)}
                  </td>
                  <td
                    style={{
                      padding: "5px",
                      fontSize: 10.5,
                      fontVariantNumeric: "tabular-nums",
                      textAlign: "right",
                      borderBottom: `1px solid ${C.innerLine}`,
                      whiteSpace: "nowrap",
                      color: C.sub,
                    }}
                  >
                    {row.hasPrev ? number(row.prev, whole) : "—"}
                  </td>
                  <td
                    style={{
                      padding: "6px",
                      textAlign: "right",
                      borderBottom: `1px solid ${C.innerLine}`,
                    }}
                  >
                    {row.hasPrev ? (
                      <ChangePill
                        dir={changeDir}
                        amount={changeValue}
                        text={changeText}
                      />
                    ) : (
                      <span style={{ fontSize: 9, color: C.muted }}>—</span>
                    )}
                  </td>
                  <td
                    style={{
                      padding: "6px",
                      borderBottom: `1px solid ${C.innerLine}`,
                      textAlign: "center",
                    }}
                  >
                    {isInv ? (
                      isTransit ? (
                        <span style={{ fontSize: 9, color: C.muted }}>—</span>
                      ) : (
                        <span style={{ fontSize: 10.5, color: C.accent }}>
                          {row.dailyUseT !== null && row.dailyUseT > 0
                            ? (row.price / row.dailyUseT).toFixed(1)
                            : "—"}
                          <span style={{ fontSize: 8, color: C.muted }}> 天</span>
                        </span>
                      )
                    ) : (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Spark values={row.trend} />
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
          {/* 库存合计行：报价板块加总没有意义，所以只在库存出现（同老项目） */}
          {isInv && own.length > 0 ? (
            <tfoot>
              <tr>
                <td style={{ padding: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span
                      style={{
                        width: 4,
                        height: 4,
                        borderRadius: 2,
                        background: C.sub,
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ fontSize: 12, color: C.title }}>合计</span>
                  </div>
                </td>
                <td
                  style={{
                    padding: "5px",
                    fontSize: 13.5,
                    textAlign: "right",
                    fontVariantNumeric: "tabular-nums",
                    color: C.total,
                  }}
                >
                  {number(invTotal, true)}
                </td>
                <td
                  style={{
                    padding: "5px",
                    fontSize: 10.5,
                    textAlign: "right",
                    fontVariantNumeric: "tabular-nums",
                    color: C.sub,
                  }}
                >
                  {hasPrev ? number(invPrev, true) : "—"}
                </td>
                <td style={{ padding: "6px", textAlign: "right" }}>
                  {hasPrev ? (
                    <ChangePill
                      dir={directionOf(invTotal - invPrev)}
                      amount={invTotal - invPrev}
                      text={number(Math.abs(invTotal - invPrev), true)}
                    />
                  ) : (
                    <span style={{ fontSize: 9, color: C.muted }}>—</span>
                  )}
                </td>
                <td style={{ padding: "6px", textAlign: "center" }}>
                  <span style={{ fontSize: 10.5, color: C.down }}>
                    {invRunway.days !== null ? invRunway.days.toFixed(1) : "—"}
                    <span style={{ fontSize: 8, color: C.muted }}> 天</span>
                  </span>
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      )}
    </section>
  )
}
