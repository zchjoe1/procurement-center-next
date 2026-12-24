"use client"

import { useRef } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { useScrollFadeReset } from "@/hooks/use-scroll-fade-reset"

import { AuthLogo } from "./auth-logo"
import { SignInCard } from "./sign-in-card"

/**
 * A group that is placed by its own size shows only once it is whole. On a
 * slow device the browser paints before all of it has arrived, and each
 * piece that came later moved what was already drawn. The card and its
 * footer are centred as one block: the title went up 22 to 122px, in 11 of
 * 20 loads at 8x CPU. The header's question is pushed to the right edge with
 * its link: it went 81px left when the link landed, in 4 of 132. Each group
 * sits those frames out and shows once, in place, when its last node, the
 * marker that ends it, is in the document.
 */
const AWAIT_WHOLE = "[&:not(:has(>[data-auth-end]))]:invisible"
/** The marker AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const END = <span data-auth-end hidden />

export function Auth() {
  const scrollerRef = useRef<HTMLElement>(null)
  // Chrome would keep the top fade once the page stops overflowing; see the hook.
  useScrollFadeReset(scrollerRef)

  return (
    // The page scrolls in its own box, one screen tall, with its scrollbar
    // hidden (no-scrollbar), where the block let the document scroll. When it
    // overflows, shadcn's scroll-fade-y fades only the edges with more past
    // them, driven by the scroll position in CSS; a page that fits has no
    // fade. It is a mask, which the shell's glass header rules out there but
    // nothing here does. Where scroll timelines are unsupported that utility
    // would fade both edges always, the logo included, so it applies only
    // where they are. Each fade comes in over the first 32px of scroll and
    // goes over the last 32px, the shell's bottom-fade timing, in place of
    // the utility's 96px, which leaves a short overflow only partly faded.
    // scroll-py-10 keeps a focused field clear of the 40px fade. Flex items
    // do not shrink below their content, so the section still centres the
    // card when it fits and overflows when it does not.
    <main
      ref={scrollerRef}
      className="no-scrollbar flex h-svh w-full scroll-py-10 flex-col overflow-y-auto bg-background text-foreground [--scroll-fade-reveal:--spacing(8)] supports-[animation-timeline:scroll()]:scroll-fade-y"
    >
      <header className="flex items-center justify-between gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:px-10">
        <AuthLogo />

        <div className={cn("flex items-center gap-2 text-xs", AWAIT_WHOLE)}>
          <span className="hidden text-muted-foreground sm:inline">
            还没有账号？
          </span>
          <Button
            variant="link"
            className="h-auto p-0 font-medium"
            nativeButton={false}
            render={<a href="/sign-up" />}
          >
            立即注册
          </Button>
          {END}
        </div>
      </header>

      <section className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8 sm:py-16">
        <div
          className={cn("flex w-full flex-col items-center gap-6", AWAIT_WHOLE)}
        >
          <SignInCard />

          <footer className="flex max-w-[26rem] flex-col items-center gap-2 text-center text-xs leading-5 text-pretty text-muted-foreground">
            <p>
              继续即表示您同意{" "}
              <a
                href="#"
                className="text-foreground underline underline-offset-4 transition-colors hover:text-primary"
              >
                《使用条款》
              </a>{" "}
              和{" "}
              <a
                href="#"
                className="text-foreground underline underline-offset-4 transition-colors hover:text-primary"
              >
                《隐私政策》
              </a>
              。
            </p>
          </footer>
          {END}
        </div>
      </section>
    </main>
  )
}
