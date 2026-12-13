import { after, NextRequest, NextResponse } from "next/server";
import { handleUpdate, type TgUpdate } from "@/lib/telegram/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function reply(ok: boolean, status = 200) {
  return NextResponse.json(
    { ok },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  if (
    !secret ||
    request.headers.get("x-telegram-bot-api-secret-token") !== secret
  ) {
    return reply(false, 401);
  }

  let update: TgUpdate;

  try {
    update = (await request.json()) as TgUpdate;
  } catch {
    return reply(false, 400);
  }

  const base = (
    process.env.TELEGRAM_BASE_URL?.trim() || request.nextUrl.origin
  ).replace(/\/+$/, "");

  after(() =>
    handleUpdate(update, base).catch((error) => {
      console.error("[telegram]", error);
    })
  );

  return reply(true);
}
