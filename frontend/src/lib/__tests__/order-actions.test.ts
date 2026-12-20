import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"

const mocks = vi.hoisted(() => {
  const tx = {
    discountCode: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    order: { count: vi.fn(), create: vi.fn() },
    cartItem: { deleteMany: vi.fn() },
    user: { findUnique: vi.fn(), update: vi.fn() },
  }
  return {
    auth: vi.fn(),
    getActiveCart: vi.fn(),
    issueGiftCoupon: vi.fn(),
    grantGuestOrderAccess: vi.fn(),
    sendOrderConfirmedEmail: vi.fn(),
    revalidatePath: vi.fn(),
    redirect: vi.fn(),
    tx,
    prisma: {
      book: { findMany: vi.fn() },
      user: { findUnique: vi.fn(), create: vi.fn() },
      $transaction: vi.fn(),
    },
  }
})

vi.mock("@/auth", () => ({ auth: mocks.auth }))
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
vi.mock("@/lib/cart-server", () => ({ getActiveCart: mocks.getActiveCart }))
vi.mock("@/lib/gift-coupon", () => ({ issueGiftCoupon: mocks.issueGiftCoupon }))
vi.mock("@/lib/order-access", () => ({
  grantGuestOrderAccess: mocks.grantGuestOrderAccess,
}))
vi.mock("@/lib/email-sender", () => ({
  sendOrderConfirmedEmail: mocks.sendOrderConfirmedEmail,
}))

import { createOrder } from "@/lib/actions/order"

const ORDER_ID = "order-12345678-aaaa-bbbb-cccc-dddddddddddd"
const USER_ID = "user-1"
const CART_ID = "cart-1"

const address = {
  recipientName: "علی رضایی",
  phone: "09123456789",
  province: "تهران",
  city: "تهران",
  addressLine: "خیابان آزادی، پلاک ۱۲، واحد ۳",
  postalCode: "1234567890",
}

const book = {
  id: "book-1",
  title: "باران و خاکستر",
  priceToman: 100000,
  inStock: true,
  status: "published",
}

function checkoutForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values: Record<string, string> = {
    contactEmail: "customer@example.com",
    ...address,
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) fd.set(key, value)
  return fd
}

function activeCart(
  items: Array<{
    bookId: string
    quantity: number
    book: { title: string }
  }> = [{ bookId: "book-1", quantity: 2, book: { title: "باران و خاکستر" } }]
) {
  return { id: CART_ID, items }
}

function discount(overrides: Record<string, unknown> = {}) {
  return {
    id: "d1",
    code: "SAVE10",
    type: "percentage",
    value: 10,
    minOrderAmount: null,
    maxDiscount: null,
    usageLimit: 5,
    userLimit: null,
    usageCount: 0,
    startsAt: null,
    expiresAt: null,
    isActive: true,
    userId: null,
    user: null,
    ...overrides,
  }
}

function p2002() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "6.12.0",
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.mockResolvedValue({ user: { id: USER_ID, role: "customer" } })
  mocks.getActiveCart.mockResolvedValue(activeCart())
  mocks.issueGiftCoupon.mockResolvedValue(undefined)
  mocks.grantGuestOrderAccess.mockResolvedValue(undefined)
  mocks.sendOrderConfirmedEmail.mockResolvedValue(null)
  mocks.prisma.book.findMany.mockResolvedValue([book])
  mocks.prisma.user.findUnique.mockResolvedValue({ id: USER_ID, name: "علی رضایی" })
  mocks.prisma.user.create.mockResolvedValue({ id: "guest-1" })
  mocks.prisma.$transaction.mockImplementation(
    async (cb: (tx: typeof mocks.tx) => unknown) => cb(mocks.tx)
  )
  mocks.tx.discountCode.findUnique.mockResolvedValue(null)
  mocks.tx.discountCode.updateMany.mockResolvedValue({ count: 1 })
  mocks.tx.discountCode.update.mockResolvedValue({})
  mocks.tx.order.count.mockResolvedValue(0)
  mocks.tx.order.create.mockResolvedValue({ id: ORDER_ID })
  mocks.tx.cartItem.deleteMany.mockResolvedValue({ count: 1 })
  mocks.tx.user.findUnique.mockResolvedValue({ savedAddresses: [] })
  mocks.tx.user.update.mockResolvedValue({})
})

describe("createOrder — validation and cart checks", () => {
  it("ورودی نامعتبر → پیام اعتبارسنجی و بدون خواندن سبد", async () => {
    const result = await createOrder(checkoutForm({ phone: "12345" }))

    expect(result).toEqual({ error: "شماره موبایل معتبر نیست (مثال: 09123456789)" })
    expect(mocks.auth).not.toHaveBeenCalled()
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
  })

  it("سبد خالی → خطا و بدون ساخت سفارش", async () => {
    mocks.getActiveCart.mockResolvedValue({ id: CART_ID, items: [] })

    const result = await createOrder(checkoutForm())

    expect(result).toEqual({ error: "سبد خرید شما خالی است." })
    expect(mocks.prisma.book.findMany).not.toHaveBeenCalled()
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
  })

  it("کتاب حذف‌شده → خطای موجود نبودن کتاب", async () => {
    mocks.getActiveCart.mockResolvedValue(
      activeCart([{ bookId: "book-x", quantity: 1, book: { title: "کتاب گم‌شده" } }])
    )
    mocks.prisma.book.findMany.mockResolvedValue([])

    const result = await createOrder(checkoutForm())

    expect(result).toEqual({ error: 'کتاب "کتاب گم‌شده" دیگر موجود نیست.' })
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
  })

  it("کتاب منتشرنشده → خطای قابل خرید نبودن", async () => {
    mocks.prisma.book.findMany.mockResolvedValue([{ ...book, status: "draft" }])

    const result = await createOrder(checkoutForm())

    expect(result).toEqual({ error: 'کتاب "باران و خاکستر" دیگر قابل خرید نیست.' })
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
  })

  it("کتاب ناموجود → خطای ناموجود بودن", async () => {
    mocks.prisma.book.findMany.mockResolvedValue([{ ...book, inStock: false }])

    const result = await createOrder(checkoutForm())

    expect(result).toEqual({ error: 'کتاب "باران و خاکستر" ناموجود است.' })
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
  })
})

describe("createOrder — logged-in customer", () => {
  it("مسیر سالم → سفارش در تراکنش ساخته می‌شود، سبد خالی و هدایت انجام می‌شود", async () => {
    const result = await createOrder(checkoutForm())

    expect(result).toBeUndefined()
    expect(mocks.getActiveCart).toHaveBeenCalledWith(USER_ID)
    expect(mocks.tx.order.create).toHaveBeenCalledWith({
      data: {
        userId: USER_ID,
        status: "pending",
        totalAmount: 200000,
        discountAmount: 0,
        appliedDiscountId: null,
        paymentMethod: "mock",
        shippingAddress: address,
        items: {
          create: [
            { bookId: "book-1", quantity: 2, unitPrice: 100000, subtotal: 200000 },
          ],
        },
      },
    })
    expect(mocks.tx.cartItem.deleteMany).toHaveBeenCalledWith({
      where: { cartId: CART_ID },
    })
    expect(mocks.tx.user.update).not.toHaveBeenCalled()
    expect(mocks.issueGiftCoupon).toHaveBeenCalledWith(ORDER_ID)
    expect(mocks.grantGuestOrderAccess).not.toHaveBeenCalled()
    expect(mocks.sendOrderConfirmedEmail).toHaveBeenCalledWith({
      to: "customer@example.com",
      orderId: ORDER_ID,
      orderNumber: ORDER_ID.slice(0, 8),
      customerName: "علی رضایی",
      totalAmount: (200000).toLocaleString("fa-IR"),
      items: [
        {
          title: "باران و خاکستر",
          quantity: 2,
          subtotal: (200000).toLocaleString("fa-IR"),
        },
      ],
    })
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sefaresh-ha")
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/discounts")
    expect(mocks.redirect).toHaveBeenCalledWith(`/sefaresh/thank-you/${ORDER_ID}`)
  })

  it("saveAddress=on → آدرس جدید به savedAddresses اضافه می‌شود", async () => {
    const fd = checkoutForm()
    fd.set("saveAddress", "on")
    mocks.tx.user.findUnique.mockResolvedValue({
      savedAddresses: [{ ...address, city: "کرج" }],
    })

    await createOrder(fd)

    expect(mocks.tx.user.update).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: { savedAddresses: [{ ...address, city: "کرج" }, address] },
    })
  })

  it("saveAddress=on با آدرس تکراری → چیزی ذخیره نمی‌شود", async () => {
    const fd = checkoutForm()
    fd.set("saveAddress", "on")
    mocks.tx.user.findUnique.mockResolvedValue({ savedAddresses: [address] })

    await createOrder(fd)

    expect(mocks.tx.user.update).not.toHaveBeenCalled()
  })

  it("خطای غیرمنتظره در تراکنش → پیام خطای عمومی و بدون هدایت", async () => {
    mocks.tx.order.create.mockRejectedValue(new Error("db down"))

    const result = await createOrder(checkoutForm())

    expect(result).toEqual({ error: "خطایی در ثبت سفارش رخ داد. دوباره تلاش کنید." })
    expect(mocks.issueGiftCoupon).not.toHaveBeenCalled()
    expect(mocks.redirect).not.toHaveBeenCalled()
  })
})

describe("createOrder — guest checkout", () => {
  it("ایمیل کاربر ثبت‌نام‌شده → درخواست ورود و بدون ساخت سفارش", async () => {
    mocks.auth.mockResolvedValue(null)
    mocks.prisma.user.findUnique.mockResolvedValueOnce({
      id: "u-real",
      passwordHash: "$2b$10$hashed",
    })

    const result = await createOrder(checkoutForm())

    expect(result).toEqual({
      error:
        "این ایمیل قبلاً ثبت‌نام کرده است. لطفاً وارد شوید یا با ایمیل دیگری خرید کنید.",
    })
    expect(mocks.getActiveCart).toHaveBeenCalledWith(null)
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
    expect(mocks.issueGiftCoupon).not.toHaveBeenCalled()
  })

  it("ایمیل جدید → حساب مهمان با ایمیل کوچک‌شده ساخته می‌شود و دسترسی مهمان داده می‌شود", async () => {
    mocks.auth.mockResolvedValue(null)
    mocks.prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ name: "مهمان" })
    mocks.prisma.user.create.mockResolvedValue({ id: "guest-1" })
    mocks.tx.order.create.mockResolvedValue({ id: ORDER_ID })

    const result = await createOrder(checkoutForm({ contactEmail: "Guest@Example.com" }))

    expect(result).toBeUndefined()
    expect(mocks.prisma.user.findUnique).toHaveBeenNthCalledWith(1, {
      where: { email: "guest@example.com" },
    })
    expect(mocks.prisma.user.create).toHaveBeenCalledWith({
      data: {
        email: "guest@example.com",
        passwordHash: "!unactivated",
        role: "customer",
        name: "مهمان",
      },
    })
    expect(mocks.tx.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "guest-1" }),
    })
    expect(mocks.grantGuestOrderAccess).toHaveBeenCalledWith(ORDER_ID)
    expect(mocks.issueGiftCoupon).toHaveBeenCalledWith(ORDER_ID)
  })

  it("حساب مهمان قبلی با همان ایمیل → دوباره ساخته نمی‌شود", async () => {
    mocks.auth.mockResolvedValue(null)
    mocks.prisma.user.findUnique
      .mockResolvedValueOnce({ id: "guest-7", passwordHash: "!unactivated" })
      .mockResolvedValueOnce({ name: "مهمان" })

    await createOrder(checkoutForm())

    expect(mocks.prisma.user.create).not.toHaveBeenCalled()
    expect(mocks.tx.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "guest-7" }),
    })
    expect(mocks.grantGuestOrderAccess).toHaveBeenCalledWith(ORDER_ID)
  })

  it("رقابت هم‌زمان در ساخت مهمان (P2002) → حساب موجود دوباره خوانده می‌شود", async () => {
    mocks.auth.mockResolvedValue(null)
    mocks.prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "guest-9", passwordHash: "!unactivated" })
      .mockResolvedValueOnce({ name: "مهمان" })
    mocks.prisma.user.create.mockRejectedValue(p2002())

    const result = await createOrder(checkoutForm())

    expect(result).toBeUndefined()
    expect(mocks.tx.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "guest-9" }),
    })
  })
})

describe("createOrder — discounts", () => {
  it("کد درصدی با سقف استفاده → سهمیه اتمیک کم می‌شود و مبلغ نهایی درست است", async () => {
    const fd = checkoutForm({ discountCode: " save10 " })
    mocks.tx.discountCode.findUnique.mockResolvedValue(discount())

    await createOrder(fd)

    expect(mocks.tx.discountCode.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { code: "SAVE10" } })
    )
    expect(mocks.tx.order.count).toHaveBeenCalledWith({
      where: { appliedDiscountId: "d1", userId: USER_ID },
    })
    expect(mocks.tx.discountCode.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "d1",
          isActive: true,
          usageCount: { lt: 5 },
          OR: [{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }],
        },
        data: { usageCount: { increment: 1 } },
      })
    )
    expect(mocks.tx.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        totalAmount: 180000,
        discountAmount: 20000,
        appliedDiscountId: "d1",
      }),
    })
  })

  it("کد مبلغ ثابت بدون سقف استفاده → شمارنده بدون شرط کم می‌شود", async () => {
    const fd = checkoutForm({ discountCode: "FLAT15" })
    mocks.tx.discountCode.findUnique.mockResolvedValue(
      discount({ code: "FLAT15", type: "fixed", value: 15000, usageLimit: null })
    )

    await createOrder(fd)

    expect(mocks.tx.discountCode.updateMany).not.toHaveBeenCalled()
    expect(mocks.tx.discountCode.update).toHaveBeenCalledWith({
      where: { id: "d1" },
      data: { usageCount: { increment: 1 } },
    })
    expect(mocks.tx.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        totalAmount: 185000,
        discountAmount: 15000,
        appliedDiscountId: "d1",
      }),
    })
  })

  it("کد اختصاصی کاربر دیگر → اعمال نمی‌شود و سفارش با مبلغ کامل ثبت می‌شود", async () => {
    const fd = checkoutForm({ discountCode: "VIP" })
    mocks.tx.discountCode.findUnique.mockResolvedValue(
      discount({ userId: "other-user", user: { id: "other-user", email: "x@example.com", name: null } })
    )

    await createOrder(fd)

    expect(mocks.tx.discountCode.updateMany).not.toHaveBeenCalled()
    expect(mocks.tx.discountCode.update).not.toHaveBeenCalled()
    expect(mocks.tx.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        totalAmount: 200000,
        discountAmount: 0,
        appliedDiscountId: null,
      }),
    })
  })

  it("سقف کد در لحظه ثبت تمام شده → خطا و بدون ساخت سفارش", async () => {
    const fd = checkoutForm({ discountCode: "SAVE10" })
    mocks.tx.discountCode.findUnique.mockResolvedValue(
      discount({ usageLimit: 1 })
    )
    mocks.tx.discountCode.updateMany.mockResolvedValue({ count: 0 })

    const result = await createOrder(fd)

    expect(result).toEqual({ error: "سقف استفاده از این کد تخفیف تکمیل شده است." })
    expect(mocks.tx.order.create).not.toHaveBeenCalled()
    expect(mocks.issueGiftCoupon).not.toHaveBeenCalled()
    expect(mocks.redirect).not.toHaveBeenCalled()
  })
})
