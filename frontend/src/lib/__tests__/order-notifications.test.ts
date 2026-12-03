import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { AdminOrderWithItems } from "@/lib/data/orders"

vi.mock("server-only", () => ({}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    order: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}))

vi.mock("@/lib/email-sender", () => ({
  sendOrderStatusEmail: vi.fn(),
  sendTransactionalEmail: vi.fn(),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

vi.mock("@/lib/actions/admin", () => ({
  requireAdmin: vi.fn(),
}))

import { prisma } from "@/lib/prisma"
import { sendOrderStatusEmail } from "@/lib/email-sender"
import { requireAdmin } from "@/lib/actions/admin"
import { notifyOrderStatusChange } from "@/lib/services/order-notifications"
import { updateOrderStatus } from "@/lib/actions/admin-order"

function asFindUniqueResult(value: unknown) {
  return value as Awaited<ReturnType<typeof prisma.order.findUnique>>
}

const baseOrder = {
  id: "order-12345678-aaaa-bbbb-cccc-dddddddddddd",
  user: { id: "u1", email: "customer@example.com", name: "مشتری نمونه" },
  totalAmount: 285000,
  shippingAddress: { recipientName: "علی رضایی", province: "تهران", city: "تهران" },
  items: [
    {
      id: "item-1",
      orderId: "order-12345678-aaaa-bbbb-cccc-dddddddddddd",
      bookId: "book-1",
      quantity: 1,
      unitPrice: 285000,
      subtotal: 285000,
      book: {
        id: "book-1",
        title: "باران و خاکستر",
        slug: "baran-o-khakestar",
        coverTone: "saffron",
      },
    },
  ],
} as unknown as AdminOrderWithItems

describe("notifyOrderStatusChange (service)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("سفارش ناموجود → بی‌صدا برمی‌گردد و ایمیلی ارسال نمی‌شود", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(asFindUniqueResult(null))

    await expect(notifyOrderStatusChange("x", "shipped")).resolves.toBeUndefined()
    expect(sendOrderStatusEmail).not.toHaveBeenCalled()
  })

  it("سفارش بدون ایمیل کاربر → بی‌صدا برمی‌گردد", async () => {
    const noEmail = { ...baseOrder, user: { id: "u1", email: null, name: null } }
    vi.mocked(prisma.order.findUnique).mockResolvedValue(asFindUniqueResult(noEmail))

    await expect(notifyOrderStatusChange("x", "delivered")).resolves.toBeUndefined()
    expect(sendOrderStatusEmail).not.toHaveBeenCalled()
  })

  it("مسیر سالم shipped → ارسال ایمیل با پارامترهای درست", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(asFindUniqueResult(baseOrder))
    vi.mocked(sendOrderStatusEmail).mockResolvedValue({
      id: "email-1",
      status: "sent",
      mock: true,
    })

    await notifyOrderStatusChange(baseOrder.id, "shipped")

    expect(sendOrderStatusEmail).toHaveBeenCalledTimes(1)
    expect(sendOrderStatusEmail).toHaveBeenCalledWith({
      to: "customer@example.com",
      orderId: baseOrder.id,
      orderNumber: baseOrder.id.slice(0, 8),
      customerName: "مشتری نمونه",
      totalAmount: (285000).toLocaleString("fa-IR"),
      items: [
        {
          title: "باران و خاکستر",
          quantity: 1,
          subtotal: (285000).toLocaleString("fa-IR"),
        },
      ],
      shippingAddress: "علی رضایی، تهران تهران",
      template: "order-shipped",
    })
  })

  it("مسیر سالم delivered → قالب order-delivered", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(asFindUniqueResult(baseOrder))
    vi.mocked(sendOrderStatusEmail).mockResolvedValue({
      id: "email-2",
      status: "sent",
      mock: true,
    })

    await notifyOrderStatusChange(baseOrder.id, "delivered")

    expect(sendOrderStatusEmail).toHaveBeenCalledWith(
      expect.objectContaining({ template: "order-delivered" })
    )
  })
})

describe("updateOrderStatus (fire-and-forget wiring)", () => {
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requireAdmin).mockResolvedValue({
      id: "admin-1",
      role: "admin",
    } as never)
    vi.mocked(prisma.order.update).mockResolvedValue({} as never)
  })

  afterEach(() => {
    errorSpy.mockClear()
  })

  it("وضعیت نامعتبر → خطا بدون کوئری و بدون اعلان", async () => {
    const result = await updateOrderStatus("order-1", "bogus")

    expect(result).toEqual({ error: "وضعیت نامعتبر است." })
    expect(prisma.order.update).not.toHaveBeenCalled()
    expect(sendOrderStatusEmail).not.toHaveBeenCalled()
  })

  it("وضعیت processing → آپدیت انجام می‌شود اما اعلانی ارسال نمی‌شود", async () => {
    const result = await updateOrderStatus("order-1", "processing")

    expect(result).toEqual({})
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: "processing", paidAt: undefined },
    })
    expect(sendOrderStatusEmail).not.toHaveBeenCalled()
  })

  it("وضعیت shipped + شکست ارسال ایمیل → خطا لاگ می‌شود و action موفق برمی‌گردد", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(asFindUniqueResult(baseOrder))
    vi.mocked(sendOrderStatusEmail).mockRejectedValue(new Error("resend down"))

    await expect(updateOrderStatus("order-1", "shipped")).resolves.toEqual({})

    await vi.waitFor(() => expect(errorSpy).toHaveBeenCalled())
    expect(errorSpy).toHaveBeenCalledWith(
      "[order-notification] failed:",
      expect.any(Error)
    )
  })

  it("وضعیت shipped + ارسال موفق → بدون لاگ خطا", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(asFindUniqueResult(baseOrder))
    vi.mocked(sendOrderStatusEmail).mockResolvedValue({
      id: "email-3",
      status: "sent",
      mock: true,
    })

    await expect(updateOrderStatus("order-1", "shipped")).resolves.toEqual({})

    await vi.waitFor(() => expect(sendOrderStatusEmail).toHaveBeenCalledTimes(1))
    expect(errorSpy).not.toHaveBeenCalled()
  })
})
