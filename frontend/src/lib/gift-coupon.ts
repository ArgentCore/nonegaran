import "server-only"
import { prisma } from "@/lib/prisma"

export async function issueGiftCoupon(orderId: string): Promise<void> {
  const code = `GIFT-${orderId.slice(0, 8).toUpperCase()}`
  const expiresAt = new Date(Date.now() + 14 * 86400000)
  try {
    await prisma.discountCode.create({
      data: {
        code,
        type: "percentage",
        value: 10,
        usageLimit: 1,
        expiresAt,
        isActive: true,
      },
    })
  } catch {
    return
  }
}
