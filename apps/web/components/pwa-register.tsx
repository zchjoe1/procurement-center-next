"use client"

import { useEffect } from "react"

/**
 * 注册 Service Worker（2026-12-21 补齐 PWA 适配）。
 *
 * - 只在生产注册：dev 的 HMR 与 SW 缓存互相打架，不添乱；
 * - 只在安全上下文（HTTPS / localhost）注册；HTTP 局域网直接跳过（浏览器本来也不给注册）；
 * - 已受控页面遇到新 SW 接管（controllerchange）才刷新一次，首次安装不刷新，
 *   避免「装完 SW 页面自己跳一下」。
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return

    let disposed = false
    let reloaded = false
    const hadController = Boolean(navigator.serviceWorker.controller)

    const onControllerChange = () => {
      if (!hadController || reloaded) return
      reloaded = true
      window.location.reload()
    }

    const register = () => {
      if (disposed) return
      void navigator.serviceWorker
        .register("/service-worker.js", { scope: "/" })
        .catch(() => {
          // 注册失败（权限/策略/网络）不影响页面使用，只是没有离线壳。
        })
    }

    if (document.readyState === "complete") register()
    else window.addEventListener("load", register, { once: true })
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange)

    return () => {
      disposed = true
      window.removeEventListener("load", register)
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange)
    }
  }, [])

  return null
}
