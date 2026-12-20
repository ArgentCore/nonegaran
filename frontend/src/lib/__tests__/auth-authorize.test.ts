import { beforeEach, describe, expect, it, vi } from "vitest"
import bcrypt from "bcryptjs"

interface MutableSession {
  user?: Record<string, unknown>
}

interface CapturedConfig {
  providers: Array<{
    authorize: (
      credentials: Record<string, string | undefined> | undefined
    ) => Promise<Record<string, unknown> | null>
  }>
  callbacks: {
    jwt: (args: {
      token: Record<string, unknown>
      user?: Record<string, unknown>
    }) => Promise<Record<string, unknown>>
    session: (args: {
      session: MutableSession
      token: Record<string, unknown>
    }) => Promise<MutableSession>
  }
}

const h = vi.hoisted(() => ({
  config: null as CapturedConfig | null,
  auth: null as ReturnType<typeof vi.fn> | null,
  userFindUnique: vi.fn(),
  mergeGuestCartToUser: vi.fn(),
}))

vi.mock("next-auth", () => {
  class CredentialsSignin extends Error {
    code = "credentials"
  }
  const NextAuth = (config: CapturedConfig) => {
    h.config = config
    const auth = vi.fn()
    h.auth = auth
    return { handlers: {}, auth, signIn: vi.fn(), signOut: vi.fn() }
  }
  return { default: NextAuth, CredentialsSignin }
})

vi.mock("next-auth/providers/credentials", () => ({
  default: (config: unknown) => config,
}))

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: h.userFindUnique } },
}))

vi.mock("@/lib/cart-server", () => ({
  mergeGuestCartToUser: h.mergeGuestCartToUser,
}))

await import("@/auth")

const config = h.config as CapturedConfig
const authorize = config.providers[0].authorize
const PASSWORD = "secret-pass-123"
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4)

function userRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "u1",
    email: "user@example.com",
    name: "کاربر نمونه",
    role: "customer",
    passwordHash: PASSWORD_HASH,
    ...overrides,
  }
}

function credentials(email: string, password: string | undefined = PASSWORD) {
  return { email, password }
}

beforeEach(() => {
  vi.clearAllMocks()
  h.userFindUnique.mockReset()
  h.mergeGuestCartToUser.mockReset()
  h.mergeGuestCartToUser.mockResolvedValue(undefined)
})

describe("authorize — credentials", () => {
  it("ایمیل یا رمز ناقص → null و بدون کوئری", async () => {
    await expect(authorize({ email: "a@example.com" })).resolves.toBeNull()
    await expect(authorize(undefined)).resolves.toBeNull()
    expect(h.userFindUnique).not.toHaveBeenCalled()
  })

  it("ایمیل با فاصله و حروف بزرگ → کوچک‌شده و بدون فاصله جست‌وجو می‌شود", async () => {
    h.userFindUnique.mockResolvedValue(
      userRow({ id: "u-ali", email: "ali@example.com", name: "علی" })
    )

    const result = await authorize(credentials("  Ali@Example.COM "))

    expect(h.userFindUnique).toHaveBeenCalledWith({
      where: { email: "ali@example.com" },
    })
    expect(result).toEqual({
      id: "u-ali",
      email: "ali@example.com",
      name: "علی",
      role: "customer",
    })
    expect(h.mergeGuestCartToUser).toHaveBeenCalledWith("u-ali")
  })

  it("کاربر ناموجود → null", async () => {
    h.userFindUnique.mockResolvedValue(null)

    await expect(authorize(credentials("nobody@example.com"))).resolves.toBeNull()
    expect(h.mergeGuestCartToUser).not.toHaveBeenCalled()
  })

  it("حساب مهمان با هش !unactivated → ورود رد می‌شود", async () => {
    h.userFindUnique.mockResolvedValue(userRow({ passwordHash: "!unactivated" }))

    await expect(authorize(credentials("guest@example.com"))).resolves.toBeNull()
    expect(h.mergeGuestCartToUser).not.toHaveBeenCalled()
  })

  it("حساب آزادشده با هش غیر bcrypt → ورود رد می‌شود", async () => {
    h.userFindUnique.mockResolvedValue(
      userRow({ passwordHash: "!released:00000000-0000-0000-0000-000000000000" })
    )

    await expect(authorize(credentials("released@example.com"))).resolves.toBeNull()
  })

  it("رمز اشتباه → null", async () => {
    h.userFindUnique.mockResolvedValue(userRow())

    await expect(
      authorize(credentials("wrong@example.com", "wrong-password"))
    ).resolves.toBeNull()
    expect(h.mergeGuestCartToUser).not.toHaveBeenCalled()
  })

  it("پس از ۵ تلاش ناموفق، تلاش ششم بدون کوئری و با کد RATE_LIMITED رد می‌شود", async () => {
    h.userFindUnique.mockResolvedValue(userRow())

    for (let i = 0; i < 5; i += 1) {
      await expect(
        authorize(credentials("rate@example.com", "wrong-password"))
      ).resolves.toBeNull()
    }

    await expect(
      authorize(credentials("rate@example.com", "wrong-password"))
    ).rejects.toMatchObject({ code: "RATE_LIMITED" })
    expect(h.userFindUnique).toHaveBeenCalledTimes(5)
  })

  it("ورود موفق شمارنده تلاش‌ها را صفر می‌کند", async () => {
    h.userFindUnique.mockResolvedValue(userRow())

    await expect(
      authorize(credentials("reset@example.com", "wrong-password"))
    ).resolves.toBeNull()
    await expect(
      authorize(credentials("reset@example.com", "wrong-password"))
    ).resolves.toBeNull()

    await expect(authorize(credentials("reset@example.com"))).resolves.toEqual(
      expect.objectContaining({ id: "u1" })
    )

    for (let i = 0; i < 5; i += 1) {
      await expect(
        authorize(credentials("reset@example.com", "wrong-password"))
      ).resolves.toBeNull()
    }

    await expect(
      authorize(credentials("reset@example.com", "wrong-password"))
    ).rejects.toMatchObject({ code: "RATE_LIMITED" })
  })

  it("خطای ادغام سبد خرید مانع ورود نمی‌شود", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    h.userFindUnique.mockResolvedValue(userRow({ id: "u-merge" }))
    h.mergeGuestCartToUser.mockRejectedValue(new Error("merge failed"))

    await expect(authorize(credentials("merge@example.com"))).resolves.toEqual(
      expect.objectContaining({ id: "u-merge" })
    )
    expect(errorSpy).toHaveBeenCalledWith(
      "[auth] cart merge failed:",
      expect.any(Error)
    )
    errorSpy.mockRestore()
  })
})

describe("callbacks — jwt and session", () => {
  it("jwt اطلاعات کاربر را به توکن اضافه می‌کند", async () => {
    const token = await config.callbacks.jwt({
      token: {},
      user: { id: "u9", role: "admin" },
    })
    expect(token).toMatchObject({ id: "u9", role: "admin" })
  })

  it("jwt بدون کاربر توکن را تغییر نمی‌دهد", async () => {
    const token = await config.callbacks.jwt({ token: { sub: "x" } })
    expect(token).toEqual({ sub: "x" })
  })

  it("session شناسه و نقش را به نشست اضافه می‌کند", async () => {
    const session = await config.callbacks.session({
      session: { user: {} },
      token: { id: "u9", role: "admin" },
    })
    expect(session.user).toMatchObject({ id: "u9", role: "admin" })
  })
})
