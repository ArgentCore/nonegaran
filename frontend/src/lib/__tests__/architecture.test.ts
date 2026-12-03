import { describe, expect, it } from "vitest"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

const srcDir = path.resolve(process.cwd(), "src")
const actionsDir = path.join(srcDir, "lib/actions")
const servicesDir = path.join(srcDir, "lib/services")

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

function collectExportedAsyncNames(source: string): string[] {
  return [...source.matchAll(/^export\s+async\s+function\s+([A-Za-z0-9_]+)/gm)].map(
    (m) => m[1]
  )
}

const clientDirectivePattern = /^['"]use client['"]/m
const serviceImportPattern = /(?:from\s+|import\s*\(\s*)["'][^"']*lib\/services/

describe("Server Action surface guard", () => {
  it("هیچ تابع notify از src/lib/actions به‌عنوان Server Action export نشده باشد", () => {
    const offenders: string[] = []
    for (const file of walk(actionsDir)) {
      const source = readFileSync(file, "utf8")
      for (const name of collectExportedAsyncNames(source)) {
        if (name.toLowerCase().startsWith("notify")) {
          offenders.push(`${path.relative(srcDir, file)} :: ${name}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it("هر ماژول داخل services باید server-only باشد و use server نداشته باشد", () => {
    expect(existsSync(servicesDir), "دایرکتوری src/lib/services باید وجود داشته باشد").toBe(
      true
    )
    const files = walk(servicesDir).filter((f) => f.endsWith(".ts"))
    expect(files.length, "حداقل یک سرویس باید وجود داشته باشد").toBeGreaterThan(0)

    for (const file of files) {
      const source = readFileSync(file, "utf8")
      expect(
        source,
        `${path.relative(srcDir, file)}: باید import "server-only" داشته باشد`
      ).toContain('import "server-only"')
      expect(
        source,
        `${path.relative(srcDir, file)}: نباید "use server" داشته باشد`
      ).not.toContain('"use server"')
    }
  })

  it("هیچ Client Component نباید ماژول‌های services را import کند", () => {
    const offenders: string[] = []
    for (const file of walk(srcDir)) {
      const source = readFileSync(file, "utf8")
      if (clientDirectivePattern.test(source) && serviceImportPattern.test(source)) {
        offenders.push(path.relative(srcDir, file))
      }
    }
    expect(offenders).toEqual([])
  })
})
