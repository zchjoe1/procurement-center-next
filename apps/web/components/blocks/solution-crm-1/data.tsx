/**
 * CRM dashboard demo data adapted from dashboard-2.
 * Deal rows keep the donor grid shape so the chart cards, filters, sorting,
 * pagination, and row actions can be reused without cross-block imports.
 */

export type DealStatus = "已定点" | "非定点" | "候选"

export type DealKind = "A级" | "B级" | "C级"

export type DealHealth = "Committed" | "Watch" | "At Risk"

export interface DealOwner {
  name: string
  initials: string
  role: string
  avatar?: string
}

export interface DealRecord {
  id: string
  name: string
  kind: DealKind
  owner: DealOwner
  domain: string
  progress: number
  tasksCompleted: number
  tasksTotal: number
  contributors: number
  blockers: number
  health: DealHealth
  dateStart: string
  dateEnd: string
  dateRange: string
  status: DealStatus
  favorite: boolean
}

export const DEAL_STATUS_OPTIONS: DealStatus[] = ["已定点", "非定点", "候选"]

/**
 * 真实供应商 → DealRecord 结构映射（版式不变，只换数据源）。
 * 字段语义：grade=分级 / domain=供货物资 / progress=定点权重 /
 * tasksCompleted=资质数 / tasksTotal=资质数+考察数 / dateRange=联系方式 /
 * status=定点状态 / health=定点信号。
 */
export function supplierToDeal(record: {
  id: string; name: string; grade: string; materials: string
  contact: string; phone: string; address: string
  certCount: number; visitCount: number
  designated: string; expiringSoon: number
}): DealRecord {
  const isDesignated = record.designated === "已定点"
  const grade = (["A级", "B级", "C级", "未分级"].includes(record.grade)
    ? record.grade
    : "未分级") as DealKind
  const progress = isDesignated ? 100 : 0
  const realName = record.contact && record.contact !== "—" ? record.contact : "联系人未登记"
  return {
    id: record.id,
    name: record.name,
    kind: grade,
    owner: { name: realName, initials: "供", role: "" },
    domain: record.materials,
    progress,
    tasksCompleted: record.certCount,
    tasksTotal: record.certCount + record.visitCount,
    contributors: 0,
    blockers: record.expiringSoon,
    health: isDesignated ? "Committed" : "Watch",
    dateStart: "",
    dateEnd: "",
    dateRange:
      record.address !== "—"
        ? record.address
        : record.phone !== "—"
          ? record.phone
          : "地址未登记",
    status: isDesignated ? "已定点" : "非定点",
    favorite: false,
  } as DealRecord
}


const dealOwners = {
  mira: {
    name: "Mira Stone",
    initials: "MS",
    role: "Enterprise AE",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&dpr=2&q=80",
  },
  leo: {
    name: "Leo Grant",
    initials: "LG",
    role: "Strategic AE",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
  },
  sana: {
    name: "Sana Qureshi",
    initials: "SQ",
    role: "Renewals lead",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&h=96&dpr=2&q=80",
  },
  nora: {
    name: "Nora Vale",
    initials: "NV",
    role: "Commercial AE",
    avatar:
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&dpr=2&q=80",
  },
  theo: {
    name: "Theo Park",
    initials: "TP",
    role: "Sales engineer",
    avatar:
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=96&h=96&dpr=2&q=80",
  },
  alex: {
    name: "Alex Johnson",
    initials: "AJ",
    role: "Customer success",
    avatar:
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=96&h=96&dpr=2&q=80",
  },
  priya: {
    name: "Priya Shah",
    initials: "PS",
    role: "Sales ops",
    avatar:
      "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=96&h=96&dpr=2&q=80",
  },
  omar: {
    name: "Omar Haddad",
    initials: "OH",
    role: "Regional director",
    avatar:
      "https://images.unsplash.com/photo-1507591064344-4c6ce005b128?w=96&h=96&dpr=2&q=80",
  },
  lena: {
    name: "Lena Wade",
    initials: "LW",
    role: "Partner manager",
  },
} satisfies Record<string, DealOwner>

export const DEAL_RECORDS: DealRecord[] = [
{
    id: "SUP-001",
    name: "宝山钢铁股份有限公司",
    kind: "A级",
    owner: dealOwners.sana,
    domain: "H08GX、H04GX",
    progress: 88,
    tasksCompleted: 6,
    tasksTotal: 8,
    contributors: 5,
    blockers: 0,
    health: "Committed",
    dateStart: "2026-06-10",
    dateEnd: "2026-06-28",
    dateRange: "Jun 10 - Jun 28, 2026",
    status: "已定点",
    favorite: true,
  },
{
    id: "SUP-002",
    name: "攀枝花钢铁有限公司",
    kind: "A级",
    owner: dealOwners.mira,
    domain: "热轧卷板、中厚板",
    progress: 82,
    tasksCompleted: 4,
    tasksTotal: 9,
    contributors: 7,
    blockers: 1,
    health: "Committed",
    dateStart: "2026-06-07",
    dateEnd: "2026-06-24",
    dateRange: "Jun 07 - Jun 24, 2026",
    status: "候选",
    favorite: false,
  },
{
    id: "SUP-003",
    name: "鞍钢股份有限公司",
    kind: "B级",
    owner: dealOwners.mira,
    domain: "钢坯、盘条",
    progress: 76,
    tasksCompleted: 5,
    tasksTotal: 8,
    contributors: 6,
    blockers: 0,
    health: "Committed",
    dateStart: "2026-06-11",
    dateEnd: "2026-07-02",
    dateRange: "Jun 11 - Jul 02, 2026",
    status: "已定点",
    favorite: false,
  },
{
    id: "SUP-004",
    name: "内蒙古君正化工",
    kind: "B级",
    owner: dealOwners.leo,
    domain: "铝矾土、耐火泥",
    progress: 68,
    tasksCompleted: 3,
    tasksTotal: 7,
    contributors: 4,
    blockers: 0,
    health: "Committed",
    dateStart: "2026-06-13",
    dateEnd: "2026-07-10",
    dateRange: "Jun 13 - Jul 10, 2026",
    status: "候选",
    favorite: false,
  },
{
    id: "SUP-005",
    name: "宁夏鑫锰业",
    kind: "C级",
    owner: dealOwners.nora,
    domain: "中碳锰铁、金属铬",
    progress: 55,
    tasksCompleted: 4,
    tasksTotal: 7,
    contributors: 5,
    blockers: 0,
    health: "Watch",
    dateStart: "2026-06-05",
    dateEnd: "2026-06-30",
    dateRange: "Jun 05 - Jun 30, 2026",
    status: "已定点",
    favorite: true,
  },
{
    id: "SUP-006",
    name: "湖南华菱涟钢",
    kind: "A级",
    owner: dealOwners.sana,
    domain: "中厚板、钢坯",
    progress: 91,
    tasksCompleted: 2,
    tasksTotal: 6,
    contributors: 3,
    blockers: 1,
    health: "Committed",
    dateStart: "2026-06-16",
    dateEnd: "2026-07-08",
    dateRange: "Jun 16 - Jul 08, 2026",
    status: "非定点",
    favorite: false,
  },
{
    id: "SUP-007",
    name: "甘肃酒泉钢铁",
    kind: "B级",
    owner: dealOwners.leo,
    domain: "焦炭、铁矿石",
    progress: 64,
    tasksCompleted: 4,
    tasksTotal: 8,
    contributors: 6,
    blockers: 0,
    health: "Watch",
    dateStart: "2026-06-18",
    dateEnd: "2026-07-12",
    dateRange: "Jun 18 - Jul 12, 2026",
    status: "候选",
    favorite: false,
  },
{
    id: "SUP-008",
    name: "山东日照钢铁",
    kind: "A级",
    owner: dealOwners.theo,
    domain: "热轧卷板",
    progress: 86,
    tasksCompleted: 6,
    tasksTotal: 8,
    contributors: 8,
    blockers: 0,
    health: "Committed",
    dateStart: "2026-06-04",
    dateEnd: "2026-06-27",
    dateRange: "Jun 04 - Jun 27, 2026",
    status: "已定点",
    favorite: false,
  },
{
    id: "SUP-009",
    name: "四川达州五金",
    kind: "C级",
    owner: dealOwners.nora,
    domain: "高强度螺栓、螺母",
    progress: 42,
    tasksCompleted: 2,
    tasksTotal: 7,
    contributors: 4,
    blockers: 2,
    health: "Watch",
    dateStart: "2026-06-20",
    dateEnd: "2026-07-18",
    dateRange: "Jun 20 - Jul 18, 2026",
    status: "非定点",
    favorite: false,
  },
{
    id: "SUP-010",
    name: "河北敬业钢铁",
    kind: "B级",
    owner: dealOwners.alex,
    domain: "盘条、钢坯",
    progress: 71,
    tasksCompleted: 5,
    tasksTotal: 8,
    contributors: 5,
    blockers: 0,
    health: "Committed",
    dateStart: "2026-06-08",
    dateEnd: "2026-07-03",
    dateRange: "Jun 08 - Jul 03, 2026",
    status: "候选",
    favorite: false,
  },
{
    id: "SUP-011",
    name: "江西铜业股份",
    kind: "A级",
    owner: dealOwners.omar,
    domain: "1#铜、A00铝",
    progress: 79,
    tasksCompleted: 4,
    tasksTotal: 7,
    contributors: 7,
    blockers: 1,
    health: "Committed",
    dateStart: "2026-06-14",
    dateEnd: "2026-07-09",
    dateRange: "Jun 14 - Jul 09, 2026",
    status: "已定点",
    favorite: true,
  },
{
    id: "SUP-012",
    name: "云南驰宏锌锗",
    kind: "C级",
    owner: dealOwners.lena,
    domain: "锌锭、铅锭",
    progress: 38,
    tasksCompleted: 1,
    tasksTotal: 6,
    contributors: 3,
    blockers: 0,
    health: "Watch",
    dateStart: "2026-06-22",
    dateEnd: "2026-07-20",
    dateRange: "Jun 22 - Jul 20, 2026",
    status: "非定点",
    favorite: false,
  }
]

export const pipelineData = [
  { value: 1180 },
  { value: 1320 },
  { value: 1260 },
  { value: 1510 },
  { value: 1430 },
  { value: 1660 },
  { value: 1580 },
  { value: 1740 },
  { value: 1690 },
  { value: 1820 },
  { value: 1760 },
  { value: 1890 },
  { value: 1840 },
  { value: 1940 },
  { value: 1940 },
]

export const forecastData = [
  { value: 390 },
  { value: 420 },
  { value: 460 },
  { value: 440 },
  { value: 510 },
  { value: 480 },
  { value: 535 },
  { value: 560 },
  { value: 520 },
  { value: 590 },
  { value: 548 },
  { value: 604 },
  { value: 572 },
  { value: 612 },
  { value: 612 },
]

export const winRateData = [
  { value: 19 },
  { value: 21 },
  { value: 20 },
  { value: 22 },
  { value: 23 },
  { value: 22 },
  { value: 24 },
  { value: 25 },
  { value: 23 },
  { value: 24 },
  { value: 25 },
  { value: 26 },
  { value: 25 },
  { value: 26 },
  { value: 26 },
]

export type TeamMember = {
  src: string
  name: string
  initials: string
}

export const TEAM_MEMBERS: TeamMember[] = [
  {
    src: dealOwners.mira.avatar,
    name: dealOwners.mira.name,
    initials: dealOwners.mira.initials,
  },
  {
    src: dealOwners.leo.avatar,
    name: dealOwners.leo.name,
    initials: dealOwners.leo.initials,
  },
  {
    src: dealOwners.sana.avatar,
    name: dealOwners.sana.name,
    initials: dealOwners.sana.initials,
  },
]

export const TEAM_EXTRA_COUNT = 6