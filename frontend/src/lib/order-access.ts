import "server-only"
import { cookies } from "next/headers"

const GUEST_ORDERS_COOKIE = "guest_orders"
const MAX_STORED_ORDERS = 20
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30

export async function getGuestOrderIds(): Promise<string[]> {
  const store = await cookies()
  const raw = store.get(GUEST_ORDERS_COOKIE)?.value
  if (!raw) return []
  return raw.split(".").filter(Boolean)
}

export async function canAccessOrder(
  orderId: string,
  orderUserId: string,
  sessionUserId: string | null
): Promise<boolean> {
  if (sessionUserId) return orderUserId === sessionUserId
  const guestOrderIds = await getGuestOrderIds()
  return guestOrderIds.includes(orderId)
}

export async function grantGuestOrderAccess(orderId: string): Promise<void> {
  const store = await cookies()
  const existing = await getGuestOrderIds()
  if (existing.includes(orderId)) return
  const next = [...existing, orderId].slice(-MAX_STORED_ORDERS)
  store.set(GUEST_ORDERS_COOKIE, next.join("."), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE,
    path: "/",
  })
}
