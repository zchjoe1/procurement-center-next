import { beforeAll, describe, expect, it, vi } from "vitest"

import { decryptSecret, encryptSecret, isEncrypted } from "./mail-secrets"

beforeAll(() => {
  vi.stubEnv("SETTINGS_ENC_KEY", "0123456789abcdef".repeat(4))
})

describe("mail-secrets 凭据加密", () => {
  it("AES-256-GCM 密文带 enc:v1: 前缀，可逆，且不含明文", () => {
    const plain = "qq-auth-code-16"
    const enc = encryptSecret(plain)
    expect(isEncrypted(enc)).toBe(true)
    expect(enc.startsWith("enc:v1:")).toBe(true)
    expect(enc).not.toContain(plain)
    expect(decryptSecret(enc)).toBe(plain)
  })

  it("空值/已加密值幂等；坏密文降级返回空串不抛", () => {
    expect(encryptSecret("")).toBe("")
    const enc = encryptSecret("secret")
    expect(encryptSecret(enc)).toBe(enc)
    expect(decryptSecret("enc:v1:not-valid-base64")).toBe("")
    expect(decryptSecret("plain-legacy")).toBe("plain-legacy")
  })
})
