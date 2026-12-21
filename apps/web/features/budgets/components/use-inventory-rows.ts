"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type {
  InventoryQuery,
  InventoryRowsPayload,
} from "./inventory-data"

/**
 * 库存页行级真数据：服务端代理已缓存 5 分钟，前端不再额外缓存。
 * 筛选/排序/分页都发给服务端，在同一份全量行上做；本地只留当前页。
 */
export function useInventoryRows(
  kind: "product" | "raw",
  enabled: boolean,
  initialData: InventoryRowsPayload | undefined,
  query: InventoryQuery
) {
  const [data, setData] = useState<InventoryRowsPayload | null>(
    initialData ?? null
  )
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(initialData?.page ?? 1)
  const [pageSize, setPageSize] = useState(initialData?.pageSize ?? 50)
  const [nonce, setNonce] = useState(0)

  const queryKey = JSON.stringify(query)
  const requestKey = JSON.stringify([queryKey, page, pageSize, nonce])
  // SSR 已带首屏数据时跳过第一次 fetch；之后任何参数变化都重新取。
  // 没有 SSR 数据时首帧必须真的取一次，不能把初始 key 当成已取过。
  // ⛔ SSR 首屏数据是「无筛选、名称升序」默认口径；从全局搜索带 ?q= 进来时
  //    已有筛选条件，必须当成没有首屏数据，否则会把未筛选结果当成搜索结果。
  const isDefaultQuery =
    !query.search &&
    !query.status &&
    !query.category &&
    (query.sort ?? "name") === "name" &&
    (query.dir ?? "asc") === "asc"
  const lastRequest = useRef(initialData && isDefaultQuery ? requestKey : null)
  const lastQuery = useRef(queryKey)
  // 请求序号：每次发起新请求都递增，只有序号仍是最新的响应才能写状态。
  const requestSeq = useRef(0)

  const load = useCallback(
    async (targetPage: number, size: number, params: InventoryQuery) => {
      if (!enabled) return
      const seq = ++requestSeq.current
      setLoading(true)
      try {
        const search = new URLSearchParams({
          kind,
          page: String(targetPage),
          pageSize: String(size),
        })
        if (params.status) search.set("status", params.status)
        if (params.category) search.set("category", params.category)
        if (params.search) search.set("search", params.search)
        if (params.sort) search.set("sort", params.sort)
        if (params.dir) search.set("dir", params.dir)
        // 接口带 private 短时缓存（60s）；筛选/分页参数都在 URL 上，按 URL 缓存即可。
        const res = await fetch(`/api/inventory-rows?${search}`)
        const json = (await res.json()) as InventoryRowsPayload & {
          error?: string
        }
        // 快速切换筛选/分页时旧响应后到，绝不能覆盖新一次取数的状态。
        if (seq !== requestSeq.current) return
        if (!res.ok) throw new Error(json?.error ?? `取数失败 HTTP ${res.status}`)
        setData(json)
        setPage(json.page)
        setPageSize(json.pageSize)
        setError(null)
      } catch (cause) {
        if (seq !== requestSeq.current) return
        setError(cause instanceof Error ? cause.message : "取数失败")
      } finally {
        if (seq === requestSeq.current) setLoading(false)
      }
    },
    [kind, enabled]
  )

  useEffect(() => {
    if (!enabled) return
    // 筛选/排序变化先回第 1 页，别用旧页码在新条件下取一次再纠正。
    if (lastQuery.current !== queryKey) {
      lastQuery.current = queryKey
      // 新 query 已生效，此刻还在飞的旧请求立刻作废，不等下一次 load 递增。
      requestSeq.current += 1
      setPage(1)
      // 已经在第 1 页时 setPage 是空操作，必须换 key 才会真的重取。
      setNonce((value) => value + 1)
      return
    }
    if (lastRequest.current === requestKey) return
    lastRequest.current = requestKey
    void load(page, pageSize, query)
  }, [enabled, queryKey, requestKey, page, pageSize, query, load])

  // 卸载时把在飞请求全部作废，避免 setState 落在已卸载组件上。
  // ⛔ 同时清掉 lastRequest：开发模式 StrictMode 会「卸载→重挂」同一实例，
  //    若不清，第一次请求被作废后重挂会误以为已取过而永远不重取（?q= 首屏空表）。
  useEffect(
    () => () => {
      requestSeq.current += 1
      lastRequest.current = null
    },
    []
  )

  const goToPage = useCallback(
    (targetPage: number, size: number = pageSize) => {
      setPage(targetPage)
      if (size !== pageSize) setPageSize(size)
    },
    [pageSize]
  )

  const reload = useCallback(() => {
    setPage(1)
    setNonce((value) => value + 1)
  }, [])

  return { data, error, loading, page, pageSize, goToPage, reload }
}
