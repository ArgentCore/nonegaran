import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userCreate: vi.fn(),
  userUpdate: vi.fn(),
  transaction: vi.fn(),
  hash: vi.fn(),
}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.userFindUnique,
      create: mocks.userCreate,
      update: mocks.userUpdate,
    },
    $transaction: mocks.transaction,
  },
}))

vi.mock("bcryptjs", () => ({
  default: { hash: mocks.hash, compare: vi.fn() },
}))

import { registerCustomer } from "@/lib/actions/customer"

const PASSWORD_HASH = "$2b$10$hashed"

function registerForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values: Record<string, string> = {
    name: "سارا محمدی",
    email: " Sara@Example.com ",
    password: "password123",
    passwordConfirm: "password123",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) fd.set(key, value)
  return fd
}

function p2002() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "6.12.0",
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.hash.mockResolvedValue(PASSWORD_HASH)
  mocks.userFindUnique.mockResolvedValue(null)
  mocks.userCreate.mockResolvedValue({})
  mocks.userUpdate.mockResolvedValue({})
  mocks.transaction.mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops))
})

describe("registerCustomer", () => {
  it("ورودی نامعتبر → خطای اعتبارسنجی و بدون هش یا کوئری", async () => {
    const result = await registerCustomer(
      registerForm({ passwordConfirm: "different-password" })
    )

    expect(result).toEqual({ error: expect.any(String) })
    expect(mocks.hash).not.toHaveBeenCalled()
    expect(mocks.userFindUnique).not.toHaveBeenCalled()
  })

  it("ایمیل حساب فعال → خطای ثبت‌نام قبلی", async () => {
    mocks.userFindUnique.mockResolvedValue({
      id: "u1",
      passwordHash: "$2b$10$existing",
    })

    const result = await registerCustomer(registerForm())

    expect(result).toEqual({ error: "این ایمیل قبلاً ثبت شده است. وارد شوید." })
    expect(mocks.transaction).not.toHaveBeenCalled()
    expect(mocks.userCreate).not.toHaveBeenCalled()
  })

  it("ایمیل حساب مهمان → حساب مهمان جدا و حساب جدید ساخته می‌شود", async () => {
    mocks.userFindUnique.mockResolvedValue({ id: "g1", passwordHash: "!unactivated" })

    const result = await registerCustomer(registerForm())

    expect(result).toEqual({})
    expect(mocks.hash).toHaveBeenCalledWith("password123", 10)
    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: "g1" },
      data: {
        email: "guest-g1@guest.nonegaran.local",
        passwordHash: expect.stringMatching(/^!released:/),
      },
    })
    expect(mocks.userCreate).toHaveBeenCalledWith({
      data: {
        email: "sara@example.com",
        passwordHash: PASSWORD_HASH,
        name: "سارا محمدی",
        role: "customer",
      },
    })
    expect(mocks.transaction).toHaveBeenCalledTimes(1)
  })

  it("ایمیل جدید → حساب با ایمیل کوچک‌شده و رمز هش‌شده ساخته می‌شود", async () => {
    const result = await registerCustomer(registerForm())

    expect(result).toEqual({})
    expect(mocks.userFindUnique).toHaveBeenCalledWith({
      where: { email: "sara@example.com" },
    })
    expect(mocks.userCreate).toHaveBeenCalledWith({
      data: {
        email: "sara@example.com",
        passwordHash: PASSWORD_HASH,
        name: "سارا محمدی",
        role: "customer",
      },
    })
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it("ایمیل تکراری هم‌زمان (P2002) → همان خطای ثبت‌نام قبلی", async () => {
    mocks.userCreate.mockRejectedValue(p2002())

    const result = await registerCustomer(registerForm())

    expect(result).toEqual({ error: "این ایمیل قبلاً ثبت شده است. وارد شوید." })
  })

  it("خطای غیرمنتظره پایگاه داده → پیام خطای عمومی", async () => {
    mocks.userCreate.mockRejectedValue(new Error("db down"))

    const result = await registerCustomer(registerForm())

    expect(result).toEqual({ error: "خطایی در ثبت‌نام رخ داد. دوباره تلاش کنید." })
  })

  it("خطای غیرمنتظره در آزادسازی مهمان → پیام خطای عمومی", async () => {
    mocks.userFindUnique.mockResolvedValue({ id: "g1", passwordHash: "!unactivated" })
    mocks.transaction.mockRejectedValue(new Error("db down"))

    const result = await registerCustomer(registerForm())

    expect(result).toEqual({ error: "خطایی در ثبت‌نام رخ داد. دوباره تلاش کنید." })
  })
})
