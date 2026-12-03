"use server"

import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache"
import { wishlistSchema } from "@/lib/validations/wishlist"

export async function toggleWishlist(
  formData: FormData
): Promise<{ added: boolean; error?: string }> {
  const session = await auth()
  if (!session?.user?.id) {
    return { added: false, error: "برای افزودن به علاقه‌مندی‌ها باید وارد شوید." }
  }

  const parsed = wishlistSchema.safeParse({
    bookId: formData.get("bookId"),
  })

  if (!parsed.success) {
    return { added: false, error: parsed.error.issues[0].message }
  }

  const { bookId } = parsed.data
  const userId = session.user.id

  const existing = await prisma.wishlist.findUnique({
    where: { userId_bookId: { userId, bookId } },
  })

  if (existing) {
    await prisma.wishlist.delete({
      where: { id: existing.id },
    })
    revalidatePath("/alaghe-mandi-ha")
    return { added: false }
  }

  await prisma.wishlist.create({
    data: { userId, bookId },
  })

  revalidatePath("/alaghe-mandi-ha")
  revalidatePath(`/ketab/[slug]`, "page")
  return { added: true }
}
