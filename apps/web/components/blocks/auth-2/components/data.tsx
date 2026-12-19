export type Testimonial = {
  id: string
  quote: string[]
  name: string
  role: string
  company: string
  avatar: string
  initials: string
}

export type FooterLink = {
  label: string
  href: string
}

/**
 * 左栏轮播的演示引述（借用 auth-2 版式，文案换成公司业务的演示内容；
 * 头像留空走首字 fallback，不再挂 Unsplash 照片）。接真实评价时替换。
 */
export const AUTH2_TESTIMONIALS: Testimonial[] = [
  {
    id: "du-testing",
    quote: [
      "每月几百批来料检测，从送样到判定全在系统里走完，不用再翻纸质台账。",
      "月末对账直接按批次回溯，争议批次几分钟就能查清来龙去脉。",
    ],
    name: "杜工",
    role: "质检科",
    company: "物资采购中心",
    avatar: "",
    initials: "杜",
  },
  {
    id: "liu-procurement",
    quote: [
      "价格行情、库存预警和采购发票汇在一处，比原来翻 NC 三个模块快得多。",
      "月底做采购分析报表，数据直接从系统里出，口径统一不用再对数。",
    ],
    name: "李明",
    role: "采购部",
    company: "物资采购中心",
    avatar: "",
    initials: "李",
  },
  {
    id: "chen-warehouse",
    quote: [
      "原材料和产品库存每天自动同步，缺料预警提前好几天就能看到。",
      "供应商资质到期自动提醒，不会再出现资质过期还在下单的情况。",
    ],
    name: "陈仓管",
    role: "仓储组",
    company: "物资采购中心",
    avatar: "",
    initials: "陈",
  },
  {
    id: "yang-quality",
    quote: [
      "检测标准库和来料检验自动比对，超标项第一时间标红。",
      "考察报告和供应商档案归在一起，审定点的时候一目了然。",
    ],
    name: "杨质检",
    role: "质量管理",
    company: "物资采购中心",
    avatar: "",
    initials: "杨",
  },
]

export const AUTH2_FOOTER_LINKS: FooterLink[] = [
  {
    label: "使用条款",
    href: "#",
  },
  {
    label: "隐私",
    href: "#",
  },
  {
    label: "帮助",
    href: "#",
  },
]
