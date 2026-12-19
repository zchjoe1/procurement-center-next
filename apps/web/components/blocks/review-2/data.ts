// Shared anchor affordance. Matches the convention across other ecommerce
// blocks: plain text color, primary hover, no permanent underline.
export const ECOMMERCE_LINK_CLASS_NAME =
  "underline-offset-4 transition-colors hover:text-primary hover:underline"

// ─────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────

export type Product = {
  name: string
  brand: { label: string; href: string }
  href: string
  rating: number
  reviewCount: number
  allReviewsHref: string
}

export type SentimentTopic = {
  id: string
  label: string
  percent: number
}

export type Review = {
  id: string
  author: string
  authorHref: string
  authorAvatar: string
  rating: 1 | 2 | 3 | 4 | 5
  postedAt: string
  title: string
  body: string
  verified: boolean
  variant: string
  helpful: number
}

// ─────────────────────────────────────────────────────────────────────────
// Demo data. Shares the Halden Wave Pro universe with review-1.
// ─────────────────────────────────────────────────────────────────────────

export const PRODUCT: Product = {
  name: "Halden Wave Pro",
  brand: { label: "Halden", href: "#" },
  href: "#",
  rating: 4.8,
  reviewCount: 1284,
  allReviewsHref: "#all-reviews",
}

// Sentiment topics with confidence percentages derived from the review
// corpus. Ordered roughly by signal strength.
export const TOPICS: SentimentTopic[] = [
  { id: "all", label: "All Reviews", percent: 100 },
  { id: "sound", label: "Sound Quality", percent: 94 },
  { id: "anc", label: "Noise Cancel", percent: 91 },
  { id: "comfort", label: "Comfort", percent: 89 },
  { id: "battery", label: "Battery", percent: 86 },
  { id: "build", label: "Build Quality", percent: 82 },
  { id: "app", label: "Companion App", percent: 78 },
]

export const REVIEWS: Review[] = [
  {
    id: "rv-001",
    author: "Mateo Halberg",
    authorHref: "#",
    authorAvatar:
      "https://images.unsplash.com/photo-1633332755192-727a05c4013d?auto=format&fit=facearea&facepad=2&w=160&h=160&q=80",
    rating: 5,
    postedAt: "4 days ago",
    title: "Disappeared a JFK red-eye into a calm cabin.",
    body: "Cancellation handled the engine wash without that pressurized ear feeling. Voice pickup on a hotel call was clean enough that nobody asked if I was outside. Worth the upgrade from my old pair, and the case finally fits in a laptop sleeve pocket.",
    verified: true,
    variant: "Onyx, LDAC",
    helpful: 248,
  },
  {
    id: "rv-002",
    author: "Yuki Tanaka",
    authorHref: "#",
    authorAvatar:
      "https://images.unsplash.com/photo-1502685104226-ee32379fefbe?auto=format&fit=facearea&facepad=2&w=160&h=160&q=80",
    rating: 5,
    postedAt: "1 week ago",
    title: "Codec switching is invisible between phone and laptop.",
    body: "Hands off iOS at lunch, back to LDAC on the work laptop, no menu wrestling. The companion app remembers EQ per source which sounds small until you live with it for a month and never have to fiddle with sliders again.",
    verified: true,
    variant: "Cloud, LDAC",
    helpful: 192,
  },
  {
    id: "rv-003",
    author: "Priya Iyer",
    authorHref: "#",
    authorAvatar:
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=facearea&facepad=2&w=160&h=160&q=80",
    rating: 4,
    postedAt: "2 weeks ago",
    title: "Battery beat the 38 hour claim on heavy ANC use.",
    body: "Tracked five working days of meetings plus an evening commute and the meter still read 22 percent. Fast charge brings them back in twelve minutes if you forget. Half star off for the included cable being a bit short.",
    verified: true,
    variant: "Sage, aptX HD",
    helpful: 156,
  },
  {
    id: "rv-004",
    author: "Jonas Brandt",
    authorHref: "#",
    authorAvatar:
      "https://images.unsplash.com/photo-1542178243-bc20204b769f?auto=format&fit=facearea&facepad=2&w=160&h=160&q=80",
    rating: 5,
    postedAt: "3 weeks ago",
    title: "Comfortable past hour four of back-to-back calls.",
    body: "Clamping force is gentler than the heavier comparable models. Earpads have memory foam that warms quickly without sweating, and the headband padding sits behind glasses temples without pinch.",
    verified: true,
    variant: "Onyx, LDAC",
    helpful: 134,
  },
  {
    id: "rv-005",
    author: "Camille Avery",
    authorHref: "#",
    authorAvatar:
      "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?auto=format&fit=facearea&facepad=2&w=160&h=160&q=80",
    rating: 4,
    postedAt: "1 month ago",
    title: "Replacement earpads arrived inside a week.",
    body: "Halden support sent fresh pads after a year of daily wear, no fuss, no questions. The fact that the cups pop off without tools is the kind of detail that earns a second purchase from me later.",
    verified: true,
    variant: "Cloud, aptX HD",
    helpful: 98,
  },
  {
    id: "rv-006",
    author: "Aki Okafor",
    authorHref: "#",
    authorAvatar:
      "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=facearea&facepad=2&w=160&h=160&q=80",
    rating: 5,
    postedAt: "1 month ago",
    title: "Holds the low end without smearing the strings.",
    body: "Tested with a hi-res FLAC of a chamber recording, the cellos kept their bowing texture and the room ambience did not collapse into a wall of bass. Stage feels wide for a closed-back, not gimmicky.",
    verified: true,
    variant: "Onyx, LDAC",
    helpful: 87,
  },
]
// ─────────────────────────────────────────────────────────────────────────
// 周报数据：把 weekly_market_items 的材料行情填进评价墙的 Review 结构。
// 只提供数据，不改组件结构 —— 组件仍是 Reviews / ReviewTile。
// ⚠️ 演示数据；rating 表达本周表现强度（涨 5 / 平 4 / 跌 3），不是用户评分。
// ─────────────────────────────────────────────────────────────────────────

export const WEEKLY_PRODUCT: Product = {
  name: "物料行情周报",
  brand: { label: "采购中心", href: "#" },
  href: "#",
  rating: 4.6,
  reviewCount: 8,
  allReviewsHref: "#",
}

export const WEEKLY_TOPICS: SentimentTopic[] = [
  // id 用英文 slug：组件里 activeTopic 的初值是 "all"，用中文 id 会导致初始无选中态。
  { id: "all", label: "全部", percent: 8 },
  { id: "steel", label: "钢材", percent: 2 },
  { id: "ferro", label: "铁合金", percent: 2 },
  { id: "nonferrous", label: "有色金属", percent: 3 },
  { id: "ore", label: "矿石", percent: 0 },
  { id: "other", label: "其他", percent: 1 },
]

export const WEEKLY_REVIEWS: Review[] = [
  {
    id: "wk-1",
    author: "H08A",
    authorHref: "#",
    authorAvatar: "",
    rating: 5,
    postedAt: "11月9日",
    title: "本周 H08A 焊线现货报价持稳，成本支撑中性，成交以刚需为主，供应端检修与复产并行、未见实…",
    body: "本周焊线 H08A 现货报价整体持稳，澳森、迁安九江等主要厂家的价格未见明显松动，热轧 Φ6… 需求端：焊线下游对应船舶、压力容器、桥梁、工程机械和钢结构等制造领域，金桥焊材的 JQ·H0…",
    verified: true,
    variant: "钢材 · 3,540 元/吨",
    helpful: 90,
  },
  {
    id: "wk-2",
    author: "不锈钢带304L",
    authorHref: "#",
    authorAvatar: "",
    rating: 5,
    postedAt: "11月9日",
    title: "本周304L不锈钢带价格持稳略偏强，成本支撑强于需求拉动。下周判断价格重心小幅上探后趋稳、以…",
    body: "本周304L不锈钢带现货价格重心总体持稳、局部小幅上探，成本端受镍系原料偏紧支撑，表现强于下… 需求端：下游家电出口订单尚可，但厨卫、建筑等内需受地产拖累偏弱，成交以刚需小单为主，补库意愿…",
    verified: true,
    variant: "钢材 · 14,300 元/吨",
    helpful: 94,
  },
  {
    id: "wk-3",
    author: "硅锰合金",
    authorHref: "#",
    authorAvatar: "",
    rating: 3,
    postedAt: "11月9日",
    title: "本周硅锰在成本坚挺与需求疲弱之间弱势拉锯，盘面走弱、现货缺乏成交指引，厂库高企压制反弹弹性。…",
    body: "本周硅锰现货延续弱势拉锯，期货盘面震荡走弱，市场情绪偏谨慎，基差报价随盘面波动，现货成交缺乏… 需求端：下游钢厂进入淡季，按需采购为主，钢招进展稀疏、出价波动有限，零售市场询盘采购积极性一…",
    verified: true,
    variant: "铁合金 · 5,750 元/吨",
    helpful: 94,
  },
  {
    id: "wk-4",
    author: "金属铬",
    authorHref: "#",
    authorAvatar: "",
    rating: 4,
    postedAt: "11月9日",
    title: "本周金属铬在成本推动与订单饱满支撑下维持强势，价格重心继续上移。下周预计仍偏强运行，但涨幅收…",
    body: "当前金属铬现货延续强势，主因上游氧化铬绿价格持续攀升形成成本推动，龙头厂商新签订单价格环比继… 需求端：军工、航空航天、燃气轮机及SOFC扩产等高端领域需求持续拉动，龙头表示满产满销、订单…",
    verified: true,
    variant: "铁合金 · 70,000 元/吨",
    helpful: 94,
  },
  {
    id: "wk-5",
    author: "锌锭",
    authorHref: "#",
    authorAvatar: "",
    rating: 5,
    postedAt: "11月9日",
    title: "本周锌价震荡偏弱，成本支撑尚存但需求疲弱、供给回升压制反弹。预计下周价格延续区间整理、重心小…",
    body: "本周锌价呈震荡偏弱走势，重心小幅下移。成本端，据10月建信期货报告，冶炼厂加工成本与硫酸等副… 需求端：下游镀锌、压铸锌合金开工环比走弱，节前备货力度不及往年。据9月末东吴证券调研，下游畏…",
    verified: true,
    variant: "有色金属 · 24,200 元/吨",
    helpful: 94,
  },
  {
    id: "wk-6",
    author: "锡锭",
    authorHref: "#",
    authorAvatar: "",
    rating: 5,
    postedAt: "11月9日",
    title: "本周锡锭震荡偏弱、重心小幅下移，需求跟进不足与宏观压制主导，矿端刚性和冶炼检修限制跌幅。预计…",
    body: "本周锡锭现货与盘面延续震荡偏弱，价格重心较前期小幅下移，主因宏观面美元走强压制有色板块，现货… 需求端：下游焊料企业订单表现一般，传统消费电子、光伏等领域未见明显放量，AI算力与半导体封装…",
    verified: true,
    variant: "有色金属 · 288,000 元/吨",
    helpful: 94,
  },
  {
    id: "wk-7",
    author: "铜",
    authorHref: "#",
    authorAvatar: "",
    rating: 5,
    postedAt: "11月9日",
    title: "本周铜价高位回调后震荡偏弱，前期投机资金离场、现货跟涨乏力，但矿端干扰与冶炼减产使供应端偏紧…",
    body: "本周铜价处于高位回调后的震荡偏弱阶段，前期由矿端叙事推动的急涨情绪已经降温，盘面资金持续离场… 需求端：电力电网仍是消费主力，但建筑与房地产用铜继续拖累，家电、电子仅小幅增长，下游在价格高…",
    verified: true,
    variant: "有色金属 · 100,740 元/吨",
    helpful: 94,
  },
  {
    id: "wk-8",
    author: "羧甲基纤维素",
    authorHref: "#",
    authorAvatar: "",
    rating: 3,
    postedAt: "11月9日",
    title: "本周羧甲基纤维素行情以持稳为主，成交偏刚需，成本与供需均缺乏方向性驱动。预计下周价格延续稳中…",
    body: "本周国内羧甲基纤维素现货交投以刚需小单为主，价格重心大体持稳，高粘度牌号与工业级通用牌号走势… 需求端：下游石油钻井、造纸涂布、食品医药及洗涤剂等领域的采购节奏平稳，出口订单对东南亚、中东…",
    verified: true,
    variant: "其他 · 9,050 元/吨",
    helpful: 94,
  },
]
