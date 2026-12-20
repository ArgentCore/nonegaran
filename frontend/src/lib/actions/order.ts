"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { checkoutSchema, type ShippingAddress } from "@/lib/validations/order"
import { getActiveCart } from "@/lib/cart-server"
import { calculateDiscount } from "@/lib/data/discounts"
import { issueGiftCoupon } from "@/lib/gift-coupon"
import { grantGuestOrderAccess } from "@/lib/order-access"
import { sendOrderConfirmedEmail } from "@/lib/email-sender"

const GUEST_PASSWORD_MARKER = "!unactivated"

class OrderError extends Error {}

export async function createOrder(formData: FormData) {
  const parsed = checkoutSchema.safeParse({
    contactEmail: String(formData.get("contactEmail") ?? ""),
    saveAddress: formData.get("saveAddress") === "on",
    shippingAddress: {
      recipientName: String(formData.get("recipientName") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      province: String(formData.get("province") ?? ""),
      city: String(formData.get("city") ?? ""),
      addressLine: String(formData.get("addressLine") ?? ""),
      postalCode: String(formData.get("postalCode") ?? ""),
    },
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const session = await auth()
  const cart = await getActiveCart(session?.user?.id ?? null)

  if (cart.items.length === 0) {
    return { error: "سبد خرید شما خالی است." }
  }

  const bookIds = cart.items.map((item) => item.bookId)
  const books = await prisma.book.findMany({
    where: { id: { in: bookIds } },
    select: { id: true, title: true, priceToman: true, inStock: true, status: true },
  })

  const booksMap = new Map(books.map((b) => [b.id, b]))
  const orderItems: Array<{ bookId: string; quantity: number; unitPrice: number; subtotal: number }> = []
  let totalAmount = 0

  for (const item of cart.items) {
    const book = booksMap.get(item.bookId)
    if (!book) {
      return { error: `کتاب "${item.book.title}" دیگر موجود نیست.` }
    }
    if (book.status !== "published") {
      return { error: `کتاب "${book.title}" دیگر قابل خرید نیست.` }
    }
    if (!book.inStock) {
      return { error: `کتاب "${book.title}" ناموجود است.` }
    }
    const subtotal = book.priceToman * item.quantity
    orderItems.push({
      bookId: book.id,
      quantity: item.quantity,
      unitPrice: book.priceToman,
      subtotal,
    })
    totalAmount += subtotal
  }

  const isGuest = !session?.user?.id
  let userId = session?.user?.id

  if (!userId) {
    const guest = await getOrCreateGuestUser(parsed.data.contactEmail)
    if (!guest) {
      return {
        error:
          "این ایمیل قبلاً ثبت‌نام کرده است. لطفاً وارد شوید یا با ایمیل دیگری خرید کنید.",
      }
    }
    userId = guest.id
  }

  const discountCodeInput = String(formData.get("discountCode") ?? "")
    .trim()
    .toUpperCase()

  let orderId = ""
  let finalTotal = totalAmount
  let discountAmount = 0

  try {
    const order = await prisma.$transaction(async (tx) => {
      let appliedDiscountId: string | null = null
      const now = new Date()

      if (discountCodeInput) {
        const discount = await tx.discountCode.findUnique({
          where: { code: discountCodeInput },
          include: { user: { select: { id: true, email: true, name: true } } },
        })

        if (discount && (!discount.userId || discount.userId === userId)) {
          const userUsage = await tx.order.count({
            where: { appliedDiscountId: discount.id, userId },
          })
          const calculation = calculateDiscount(discount, totalAmount, userUsage)

          if (calculation.valid && calculation.discountAmount) {
            if (discount.usageLimit !== null) {
              const claimed = await tx.discountCode.updateMany({
                where: {
                  id: discount.id,
                  isActive: true,
                  usageCount: { lt: discount.usageLimit },
                  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
                },
                data: { usageCount: { increment: 1 } },
              })
              if (claimed.count === 0) {
                throw new OrderError("سقف استفاده از این کد تخفیف تکمیل شده است.")
              }
            } else {
              await tx.discountCode.update({
                where: { id: discount.id },
                data: { usageCount: { increment: 1 } },
              })
            }
            discountAmount = calculation.discountAmount
            appliedDiscountId = discount.id
          }
        }
      }

      finalTotal = totalAmount - discountAmount

      const created = await tx.order.create({
        data: {
          userId,
          status: "pending",
          totalAmount: finalTotal,
          discountAmount,
          appliedDiscountId,
          paymentMethod: "mock",
          shippingAddress: parsed.data.shippingAddress,
          items: { create: orderItems },
        },
      })

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } })

      if (parsed.data.saveAddress) {
        await saveUserAddress(tx, userId, parsed.data.shippingAddress)
      }

      return created
    })
    orderId = order.id
  } catch (e) {
    if (e instanceof OrderError) {
      return { error: e.message }
    }
    return { error: "خطایی در ثبت سفارش رخ داد. دوباره تلاش کنید." }
  }

  await issueGiftCoupon(orderId)

  if (isGuest) {
    await grantGuestOrderAccess(orderId)
  }

  revalidatePath("/")
  revalidatePath("/sefaresh-ha")
  revalidatePath("/admin/discounts")

  // ایمیل تأیید سفارش (fire-and-forget)
  const userEmail = parsed.data.contactEmail
  if (userEmail) {
    const customerUser = await prisma.user.findUnique({ where: { id: userId } })
    const customerName = customerUser?.name || "مشتری عزیز"
    sendOrderConfirmedEmail({
      to: userEmail,
      orderId,
      orderNumber: orderId.slice(0, 8),
      customerName,
      totalAmount: finalTotal.toLocaleString("fa-IR"),
      items: orderItems.map((i) => {
        const b = booksMap.get(i.bookId)!
        return {
          title: b.title,
          quantity: i.quantity,
          subtotal: i.subtotal.toLocaleString("fa-IR"),
        }
      }),
    })
  }
  redirect(`/sefaresh/thank-you/${orderId}`)
}

async function getOrCreateGuestUser(email: string) {
  const normalized = email.trim().toLowerCase()
  const existing = await prisma.user.findUnique({ where: { email: normalized } })
  if (existing) {
    return existing.passwordHash === GUEST_PASSWORD_MARKER ? existing : null
  }
  try {
    return await prisma.user.create({
      data: {
        email: normalized,
        passwordHash: GUEST_PASSWORD_MARKER,
        role: "customer",
        name: "مهمان",
      },
    })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const raced = await prisma.user.findUnique({ where: { email: normalized } })
      return raced && raced.passwordHash === GUEST_PASSWORD_MARKER ? raced : null
    }
    throw e
  }
}

async function saveUserAddress(
  tx: Prisma.TransactionClient,
  userId: string,
  address: ShippingAddress
) {
  const user = await tx.user.findUnique({ where: { id: userId } })
  const existing = (user?.savedAddresses as object[] | null) ?? []
  const isDuplicate = existing.some((a) => JSON.stringify(a) === JSON.stringify(address))
  if (isDuplicate) return
  await tx.user.update({
    where: { id: userId },
    data: { savedAddresses: [...existing, address] },
  })
}

export async function getSavedAddresses(): Promise<object[]> {
  const session = await auth()
  if (!session?.user?.id) return []
  const user = await prisma.user.findUnique({ where: { id: session.user.id } })
  return (user?.savedAddresses as object[]) ?? []
}
