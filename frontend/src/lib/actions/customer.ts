"use server"

import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import bcrypt from "bcryptjs"
import { customerRegisterSchema } from "@/lib/validations/customer"

const UNACTIVATED_HASH = "!unactivated"

export async function registerCustomer(
  formData: FormData
): Promise<{ error?: string }> {
  const parsed = customerRegisterSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
    passwordConfirm: String(formData.get("passwordConfirm") ?? ""),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10)

  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  })

  if (existing) {
    if (existing.passwordHash !== UNACTIVATED_HASH) {
      return { error: "این ایمیل قبلاً ثبت شده است. وارد شوید." }
    }

    // حساب مهمان را از این ایمیل جدا می‌کنیم تا ثبت‌نام جدید سفارش‌های مهمان را به ارث نبرد.
    const guestAlias = `guest-${existing.id}@guest.nonegaran.local`
    try {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: existing.id },
          data: {
            email: guestAlias,
            passwordHash: `!released:${globalThis.crypto.randomUUID()}`,
          },
        }),
        prisma.user.create({
          data: {
            email: parsed.data.email,
            passwordHash,
            name: parsed.data.name || null,
            role: "customer",
          },
        }),
      ])
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        return { error: "این ایمیل قبلاً ثبت شده است. وارد شوید." }
      }
      return { error: "خطایی در ثبت‌نام رخ داد. دوباره تلاش کنید." }
    }
    return {}
  }

  try {
    await prisma.user.create({
      data: {
        email: parsed.data.email,
        passwordHash,
        name: parsed.data.name || null,
        role: "customer",
      },
    })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "این ایمیل قبلاً ثبت شده است. وارد شوید." }
    }
    return { error: "خطایی در ثبت‌نام رخ داد. دوباره تلاش کنید." }
  }

  return {}
}
