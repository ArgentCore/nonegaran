import "server-only"

import { prisma } from "@/lib/prisma"
import { sendOrderStatusEmail } from "@/lib/email-sender"

export async function notifyOrderStatusChange(
  orderId: string,
  newStatus: "shipped" | "delivered"
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: { select: { email: true, name: true } },
      items: { include: { book: { select: { title: true } } } },
    },
  })
  if (!order || !order.user?.email) return

  const addr = order.shippingAddress as {
    recipientName?: string
    province?: string
    city?: string
  } | null
  const shippingAddress = addr
    ? `${addr.recipientName ?? ""}، ${addr.province ?? ""} ${addr.city ?? ""}`.trim()
    : undefined

  const template: "order-shipped" | "order-delivered" =
    newStatus === "shipped" ? "order-shipped" : "order-delivered"

  await sendOrderStatusEmail({
    to: order.user.email,
    orderId: order.id,
    orderNumber: order.id.slice(0, 8),
    customerName: order.user.name || "مشتری عزیز",
    totalAmount: order.totalAmount.toLocaleString("fa-IR"),
    items: order.items.map((i) => ({
      title: i.book.title,
      quantity: i.quantity,
      subtotal: i.subtotal.toLocaleString("fa-IR"),
    })),
    shippingAddress,
    template,
  })
}
