import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  const redirect = vi.fn(() => {
    throw new Error("NEXT_REDIRECT")
  })
  return { auth: vi.fn(), redirect }
})

vi.mock("@/auth", () => ({ auth: mocks.auth }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))

import { requireAdmin } from "@/lib/actions/admin"

describe("requireAdmin", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("بدون نشست → هدایت به صفحه اصلی", async () => {
    mocks.auth.mockResolvedValue(null)

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT")
    expect(mocks.redirect).toHaveBeenCalledWith("/")
  })

  it("کاربر عادی → هدایت به صفحه اصلی", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "u1", role: "customer" } })

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT")
    expect(mocks.redirect).toHaveBeenCalledWith("/")
  })

  it("ادمین → شیء کاربر برمی‌گردد بدون هدایت", async () => {
    const admin = { id: "admin-1", role: "admin" }
    mocks.auth.mockResolvedValue({ user: admin })

    await expect(requireAdmin()).resolves.toBe(admin)
    expect(mocks.redirect).not.toHaveBeenCalled()
  })
})
