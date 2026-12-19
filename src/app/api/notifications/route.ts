import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();

  const [notifications, unread] = await Promise.all([
    db.notification.findMany({ orderBy: { createdAt: "desc" }, take: 60 }),
    db.notification.count({ where: { isRead: false } }),
  ]);

  return NextResponse.json({
    notifications: notifications.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      platform: n.platform,
      orderId: n.orderId,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
    unread,
  });
}

/** Tandai sudah dibaca (semua atau satu). */
export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    id?: string;
    all?: boolean;
  } | null;

  if (body?.all) {
    await db.notification.updateMany({ data: { isRead: true } });
  } else if (body?.id) {
    await db.notification.update({ where: { id: body.id }, data: { isRead: true } });
  } else {
    return NextResponse.json({ error: "Tentukan id atau all" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
