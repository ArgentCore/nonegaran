import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"

class RateLimitSignin extends CredentialsSignin {
  code = "RATE_LIMITED"
}

const rateLimit = new Map<string, { count: number; resetAt: number }>()
const MAX_ATTEMPTS = 5
const WINDOW_MS = 15 * 60 * 1000
const MAX_TRACKED_EMAILS = 1000

function pruneRateLimit(now: number) {
  for (const [key, entry] of rateLimit) {
    if (now > entry.resetAt) rateLimit.delete(key)
  }
  while (rateLimit.size >= MAX_TRACKED_EMAILS) {
    const oldest = rateLimit.keys().next().value
    if (oldest === undefined) break
    rateLimit.delete(oldest)
  }
}

function checkRateLimit(email: string): boolean {
  const now = Date.now()
  const entry = rateLimit.get(email)
  if (!entry || now > entry.resetAt) {
    if (rateLimit.size >= MAX_TRACKED_EMAILS) pruneRateLimit(now)
    rateLimit.set(email, { count: 0, resetAt: now + WINDOW_MS })
    return true
  }
  return entry.count < MAX_ATTEMPTS
}

function recordFailure(email: string) {
  const entry = rateLimit.get(email)
  if (entry) {
    entry.count += 1
  }
}

function resetRateLimit(email: string) {
  rateLimit.delete(email)
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "ایمیل", type: "email" },
        password: { label: "رمز عبور", type: "password" },
      },
      async authorize(credentials) {
        const rawEmail = credentials?.email as string | undefined
        const password = credentials?.password as string | undefined

        if (!rawEmail || !password) return null

        const email = rawEmail.trim().toLowerCase()

        if (!checkRateLimit(email)) {
          throw new RateLimitSignin()
        }

        const user = await prisma.user.findUnique({ where: { email } })
        if (!user) {
          recordFailure(email)
          return null
        }

        if (!user.passwordHash.startsWith("$2")) return null

        const valid = await bcrypt.compare(password, user.passwordHash)
        if (!valid) {
          recordFailure(email)
          return null
        }

        resetRateLimit(email)

        try {
          const { mergeGuestCartToUser } = await import("@/lib/cart-server")
          await mergeGuestCartToUser(user.id)
        } catch (e) {
          console.error("[auth] cart merge failed:", e)
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name ?? undefined,
          role: user.role,
        }
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },

  pages: {
    signIn: "/admin/login",
  },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id as string
        token.role = (user as { role: string }).role
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.role = token.role as string
      }
      return session
    },
  },
})
