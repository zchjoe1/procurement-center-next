export function MarketingHero() {
  return (
    <div className="flex max-w-xl flex-col gap-7 sm:gap-8">
      <div className="border-border/60 bg-background/80 text-foreground/70 inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium tracking-tight backdrop-blur-sm">
        <span className="bg-primary size-1.5 rounded-full" aria-hidden="true" />
        <span>物资采购中心 · 内部系统</span>
      </div>
      <h1 className="text-foreground text-4xl leading-[1.02] font-semibold tracking-[-0.02em] text-balance sm:text-5xl lg:text-[56px]">
        采购与检测，{" "}
        <span className="bg-gradient-to-r from-orange-500 via-pink-500 to-violet-500 bg-clip-text text-transparent">
          一处看清
        </span>
        。
      </h1>
      <p className="text-muted-foreground max-w-xl text-base leading-relaxed text-pretty sm:text-lg">
        覆盖采购分析、质量检测、合同发票与标准知识库。
      </p>
    </div>
  )
}