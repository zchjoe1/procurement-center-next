import { memo } from "react"
import { cn } from "cn"

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]

/** One column, memoised: an entry re-renders only the digits it moved. */
const Digit = memo(function Digit({ digit }: { digit: number }) {
  return (
    <span className="relative inline-block h-[1lh] overflow-hidden">
      <span
        className="flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
        style={{ transform: `translateY(${digit * -10}%)` }}
      >
        {DIGITS.map((face) => (
          <span key={face} className="h-[1lh]">
            {face}
          </span>
        ))}
      </span>
    </span>
  )
})

export function RollingNumber({
  value,
  className,
}: {
  value: string
  className?: string
}) {
  const chars = value.split("")
  return (
    <span className={cn("inline-flex tabular-nums", className)}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="inline-flex">
        {chars.map((char, index) => {
          const slot = chars.length - index
          return /\d/.test(char) ? (
            <Digit key={`digit-${slot}`} digit={Number(char)} />
          ) : (
            <span key={`glyph-${slot}`} className="whitespace-pre">
              {char}
            </span>
          )
        })}
      </span>
    </span>
  )
}
