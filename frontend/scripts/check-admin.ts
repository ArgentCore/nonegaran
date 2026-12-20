import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const candidate = process.env.ADMIN_CHECK_PASSWORD ?? process.argv[2]
  if (!candidate) {
    console.error('❌ رمز را به‌صورت آرگومان یا ADMIN_CHECK_PASSWORD بده.')
    process.exit(1)
  }

  const user = await prisma.user.findUnique({ where: { email: 'admin@nonegaran.local' } })
  if (!user) {
    console.log('❌ Admin user در database پیدا نشد')
    return
  }
  console.log('✅ Admin پیدا شد:', user.email, '| role:', user.role)
  const ok = await bcrypt.compare(candidate, user.passwordHash)
  console.log(ok ? '✅ Password verify می‌شود' : '❌ Password verify نمی‌شود')
  console.log('hash prefix:', user.passwordHash.slice(0, 7))
}

main().finally(() => prisma.$disconnect())
