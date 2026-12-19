import { startPageProgress } from "@/components/top-progress-bar"

// Next.js calls this when an App Router navigation starts, synchronously and
// before it requests the next page (node_modules/next/dist/docs/01-app/
// 03-api-reference/03-file-conventions/instrumentation-client.md). It is how
// navigations from code start the page-load bar: router.push and
// router.replace, with no link click for the bar's own listener to see.
//
// For a link click the bar is already ramping, started earlier by that
// listener, and this start is ignored. For back and forward the URL has
// already changed when Next calls this, so `startPageProgress` sees the
// current route and does nothing; the bar's Navigation API and popstate
// listeners start those.
export function onRouterTransitionStart(url: string) {
  startPageProgress(url)
}
