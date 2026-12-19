/** 台账写操作总开关：与其它写开关一致，未设置 / 非 1 即关（503）。 */
export function ledgerWritesEnabled(): boolean {
  return /^(1|true|yes|on)$/i.test(process.env.ALLOW_LEDGER_WRITES ?? "")
}
