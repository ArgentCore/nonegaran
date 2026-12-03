import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    book: {
      findUnique: vi.fn(),
    },
  },
}))

vi.mock("@/lib/data/wishlist", () => ({
  getUsersWishlistingBook: vi.fn(),
}))

vi.mock("@/lib/email-sender", () => ({
  sendTransactionalEmail: vi.fn(),
}))

import { prisma } from "@/lib/prisma"
import { getUsersWishlistingBook } from "@/lib/data/wishlist"
import { sendTransactionalEmail } from "@/lib/email-sender"
import { notifyBackInStock } from "@/lib/services/back-in-stock"

function asBookResult(value: unknown) {
  return value as Awaited<ReturnType<typeof prisma.book.findUnique>>
}

const bookFixture = {
  id: "book-1",
  title: "سکوت مرمر",
  slug: "sokoot-e-marmar",
  priceToman: 320000,
}

const usersFixture = [
  { userId: "u1", email: "a@example.com", name: "الف" },
  { userId: "u2", email: "b@example.com", name: null },
]

describe("notifyBackInStock (service)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("کتاب ناموجود در DB → ۰ و بدون ارسال ایمیل", async () => {
    vi.mocked(prisma.book.findUnique).mockResolvedValue(asBookResult(null))

    await expect(notifyBackInStock("x")).resolves.toBe(0)
    expect(getUsersWishlistingBook).not.toHaveBeenCalled()
    expect(sendTransactionalEmail).not.toHaveBeenCalled()
  })

  it("دو کاربر علاقه‌مند → ارسال به هر دو و شمارش ۲", async () => {
    vi.mocked(prisma.book.findUnique).mockResolvedValue(asBookResult(bookFixture))
    vi.mocked(getUsersWishlistingBook).mockResolvedValue(usersFixture)
    vi.mocked(sendTransactionalEmail).mockResolvedValue({
      id: "email-1",
      status: "sent",
      mock: true,
    })

    await expect(notifyBackInStock("book-1")).resolves.toBe(2)

    expect(sendTransactionalEmail).toHaveBeenCalledTimes(2)
    expect(sendTransactionalEmail).toHaveBeenNthCalledWith(1, {
      template: "back-in-stock",
      to: "a@example.com",
      data: {
        customerName: "الف",
        bookTitle: "سکوت مرمر",
        bookUrl: "/ketab/sokoot-e-marmar",
        price: (320000).toLocaleString("fa-IR"),
      },
    })
    expect(sendTransactionalEmail).toHaveBeenNthCalledWith(2, {
      template: "back-in-stock",
      to: "b@example.com",
      data: {
        customerName: "مشتری عزیز",
        bookTitle: "سکوت مرمر",
        bookUrl: "/ketab/sokoot-e-marmar",
        price: (320000).toLocaleString("fa-IR"),
      },
    })
  })

  it("شکست ارسال برای یک کاربر → فقط موفق‌ها شمرده می‌شوند", async () => {
    vi.mocked(prisma.book.findUnique).mockResolvedValue(asBookResult(bookFixture))
    vi.mocked(getUsersWishlistingBook).mockResolvedValue(usersFixture)
    vi.mocked(sendTransactionalEmail)
      .mockResolvedValueOnce({ id: "email-1", status: "sent", mock: true })
      .mockResolvedValueOnce({
        id: "email-2",
        status: "failed",
        mock: false,
        error: "HTTP 500",
      })

    await expect(notifyBackInStock("book-1")).resolves.toBe(1)
  })
})
