import { PrismaClient } from '@prisma/client'
import { PrismaLibSQL } from '@prisma/adapter-libsql'
import { mkdirSync } from 'fs'
import path from 'path'

/**
 * Koneksi database — dua mode:
 *
 * 1) Lokal (default, gratis, tanpa internet, TANPA perlu file .env):
 *    Data tersimpan otomatis di file `db/custom.db` (folder & tabel
 *    dibuat sendiri saat aplikasi pertama kali dijalankan).
 *
 * 2) Cloud Turso (gratis, data permanen — untuk hosting Vercel):
 *    DATABASE_URL="libsql://nama-db-nama-akun.turso.io"
 *    DATABASE_AUTH_TOKEN="eyJ..."  (token dari dashboard Turso)
 */
const databaseUrl = process.env.DATABASE_URL ?? ''

export const isCloudDb = databaseUrl.startsWith('libsql://')

function createDb(): PrismaClient {
  // Mode cloud Turso/libSQL
  if (isCloudDb) {
    return new PrismaClient({
      adapter: new PrismaLibSQL({
        url: databaseUrl,
        authToken: process.env.DATABASE_AUTH_TOKEN ?? '',
      }),
    })
  }

  // Mode lokal: selalu file SQLite di <folder proyek>/db/custom.db.
  // Path absolut + folder dibuat otomatis agar jalan di komputer mana pun
  // walau belum ada file .env / folder db / `prisma db push`.
  const dbFile = path.join(process.cwd(), 'db', 'custom.db')
  mkdirSync(path.dirname(dbFile), { recursive: true })
  const url = `file:${dbFile.split(path.sep).join('/')}`
  return new PrismaClient({ log: ['query'], datasourceUrl: url })
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  createDb()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
