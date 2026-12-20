import { beforeEach, describe, expect, it, vi } from "vitest"

const hoisted = vi.hoisted(() => ({ cookies: vi.fn() }))

vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({ cookies: hoisted.cookies }))

import {
  canAccessOrder,
  getGuestOrderIds,
  grantGuestOrderAccess,
} from "@/lib/order-access"

const ORDER_A = "aaaaaaaa-0000-0000-0000-000000000001"
const ORDER_B = "bbbbbbbb-0000-0000-0000-000000000002"

function cookieStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  const set = vi.fn((name: string, value: string) => {
    values.set(name, value)
  })
  return {
    set,
    get: (name: string) =>
      values.has(name) ? { value: values.get(name) as string } : undefined,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("canAccessOrder", () => {
  it("کاربر وارد‌شده و صاحب سفارش → دسترسی دارد", async () => {
    await expect(canAccessOrder(ORDER_A, "user-1", "user-1")).resolves.toBe(true)
  })

  it("کاربر وارد‌شده ولی نه صاحب سفارش → دسترسی ندارد", async () => {
    await expect(canAccessOrder(ORDER_A, "user-1", "user-2")).resolves.toBe(false)
  })

  it("مهمان بدون کوکی → دسترسی ندارد", async () => {
    hoisted.cookies.mockResolvedValue(cookieStore())

    await expect(canAccessOrder(ORDER_A, "guest-1", null)).resolves.toBe(false)
  })

  it("مهمان با شناسه سفارش در کوکی → دسترسی دارد", async () => {
    hoisted.cookies.mockResolvedValue(
      cookieStore({ guest_orders: `${ORDER_B}.${ORDER_A}` })
    )

    await expect(canAccessOrder(ORDER_A, "guest-1", null)).resolves.toBe(true)
  })

  it("مهمان با کوکیِ سفارش دیگر → دسترسی ندارد", async () => {
    hoisted.cookies.mockResolvedValue(cookieStore({ guest_orders: ORDER_B }))

    await expect(canAccessOrder(ORDER_A, "guest-1", null)).resolves.toBe(false)
  })
})

describe("getGuestOrderIds", () => {
  it("کوکی نبود → آرایه خالی", async () => {
    hoisted.cookies.mockResolvedValue(cookieStore())

    await expect(getGuestOrderIds()).resolves.toEqual([])
  })

  it("شناسه‌ها با نقطه جدا و بخش‌های خالی حذف می‌شوند", async () => {
    hoisted.cookies.mockResolvedValue(
      cookieStore({ guest_orders: `${ORDER_A}..${ORDER_B}.` })
    )

    await expect(getGuestOrderIds()).resolves.toEqual([ORDER_A, ORDER_B])
  })
})

describe("grantGuestOrderAccess", () => {
  it("کوکی امن httpOnly با شناسه جدید تنظیم می‌شود", async () => {
    const store = cookieStore()
    hoisted.cookies.mockResolvedValue(store)

    await grantGuestOrderAccess(ORDER_A)

    expect(store.set).toHaveBeenCalledWith("guest_orders", ORDER_A, {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    })
  })

  it("شناسه جدید به انتهای فهرست اضافه می‌شود", async () => {
    const store = cookieStore({ guest_orders: ORDER_A })
    hoisted.cookies.mockResolvedValue(store)

    await grantGuestOrderAccess(ORDER_B)

    expect(store.set).toHaveBeenCalledWith(
      "guest_orders",
      `${ORDER_A}.${ORDER_B}`,
      expect.any(Object)
    )
  })

  it("شناسه تکراری دوباره نوشته نمی‌شود", async () => {
    const store = cookieStore({ guest_orders: ORDER_A })
    hoisted.cookies.mockResolvedValue(store)

    await grantGuestOrderAccess(ORDER_A)

    expect(store.set).not.toHaveBeenCalled()
  })

  it("فهرست به ۲۰ سفارش آخر محدود می‌شود", async () => {
    const ids = Array.from({ length: 20 }, (_, i) => `order-${i}`)
    const store = cookieStore({ guest_orders: ids.join(".") })
    hoisted.cookies.mockResolvedValue(store)

    await grantGuestOrderAccess("order-20")

    expect(store.set).toHaveBeenCalledWith(
      "guest_orders",
      [...ids.slice(1), "order-20"].join("."),
      expect.any(Object)
    )
  })
})
