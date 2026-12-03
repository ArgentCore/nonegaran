import "server-only"

import { prisma } from "@/lib/prisma"
import { getUsersWishlistingBook } from "@/lib/data/wishlist"
import { sendTransactionalEmail } from "@/lib/email-sender"

export async function notifyBackInStock(bookId: string): Promise<number> {
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: { id: true, title: true, slug: true, priceToman: true },
  })
  if (!book) return 0

  const users = await getUsersWishlistingBook(bookId)
  let sentCount = 0

  for (const user of users) {
    const result = await sendTransactionalEmail({
      template: "back-in-stock",
      to: user.email,
      data: {
        customerName: user.name || "مشتری عزیز",
        bookTitle: book.title,
        bookUrl: `/ketab/${book.slug}`,
        price: book.priceToman.toLocaleString("fa-IR"),
      },
    })
    if (result.status === "sent") sentCount++
  }

  return sentCount
}
