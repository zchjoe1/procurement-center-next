// @vitest-environment node
import { EventEmitter } from "node:events"
import type tls from "node:tls"

import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  resolveSafeImapTarget: vi.fn(),
}))

vi.mock("node:tls", () => ({
  default: { connect: mocks.connect },
  connect: mocks.connect,
}))

vi.mock("@/lib/mail-host-guard", () => ({
  resolveSafeImapTarget: mocks.resolveSafeImapTarget,
}))

import { MiniImap } from "./mail-imap"

function fakeSocket() {
  const ee = new EventEmitter() as EventEmitter & {
    setTimeout: ReturnType<typeof vi.fn>
    end: ReturnType<typeof vi.fn>
    write: ReturnType<typeof vi.fn>
  }
  ee.setTimeout = vi.fn()
  ee.end = vi.fn()
  ee.write = vi.fn((_data: string, cb?: (err?: Error | null) => void) => cb?.(null))
  return ee
}

beforeEach(() => {
  mocks.connect.mockReset()
  mocks.resolveSafeImapTarget.mockReset()
})

describe("MiniImap TLS 证书校验", () => {
  it("连接域名 IMAP 时启用 rejectUnauthorized: true 并携带 servername", async () => {
    mocks.resolveSafeImapTarget.mockResolvedValue({
      host: "imap.qq.com",
      address: "183.47.101.192",
      port: 993,
      family: 4,
    })
    const sock = fakeSocket()
    mocks.connect.mockImplementation((_opts: tls.ConnectionOptions) => {
      queueMicrotask(() => sock.emit("data", Buffer.from("* OK ready\r\n")))
      return sock
    })

    const client = new MiniImap({ host: "imap.qq.com", port: 993 })
    await client.connect()

    expect(mocks.connect).toHaveBeenCalledTimes(1)
    expect(mocks.connect.mock.calls[0][0]).toEqual({
      host: "183.47.101.192",
      port: 993,
      servername: "imap.qq.com",
      rejectUnauthorized: true,
    })
  })

  it("连接公网 IP 字面量 IMAP 时仍启用 rejectUnauthorized: true 且不设 servername", async () => {
    mocks.resolveSafeImapTarget.mockResolvedValue({
      host: "93.184.216.34",
      address: "93.184.216.34",
      port: 993,
      family: 4,
    })
    const sock = fakeSocket()
    mocks.connect.mockImplementation((_opts: tls.ConnectionOptions) => {
      queueMicrotask(() => sock.emit("data", Buffer.from("* OK ready\r\n")))
      return sock
    })

    const client = new MiniImap({ host: "93.184.216.34", port: 993 })
    await client.connect()

    expect(mocks.connect.mock.calls[0][0]).toEqual({
      host: "93.184.216.34",
      port: 993,
      rejectUnauthorized: true,
    })
  })
})
