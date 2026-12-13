import { detectInput } from "@/lib/detect/detect";
import { getPlatform } from "@/lib/detect/platforms";
import { AppError } from "@/lib/errors";
import { fileName } from "@/lib/media/filename";
import { getProvider } from "@/lib/providers/registry";
import type { MediaResult } from "@/lib/providers/types";
import {
  FILE_LIMIT,
  removeMessage,
  sendAction,
  sendFile,
  sendGroup,
  sendText,
  type GroupItem,
} from "./api";

type TgMessage = {
  message_id: number;
  chat: { id: number; type: string };
  from?: { id: number };
  text?: string;
  caption?: string;
};

export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
};

type Ctx = {
  chatId: number;
  replyTo: number;
  base: string;
};

type Item = {
  kind: "photo" | "video";
  url: string;
  name: string;
};

type Grabbed =
  | { ok: true; data: ArrayBuffer; type: string }
  | { ok: false; url: string };

type LinkResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

const GROUP_LIMIT = 45 * 1024 * 1024;
const GROUP_SIZE = 10;

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const MIME: Record<string, string> = {
  mp4: "video/mp4",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

const HELP = [
  "Orbit Media Downloader",
  "",
  "Kirim link TikTok, Instagram, YouTube, X, Threads, Pinterest, atau Spotify, nanti medianya saya kirim ke sini.",
  "",
  "YouTube: tambahkan 1080p, 720p, 480p, 360p, atau 240p untuk memilih kualitas, atau mp3 untuk audio saja.",
  "Contoh: https://youtu.be/xxxx 720p",
  "",
  "Batas kirim bot Telegram adalah 50 MB per file.",
].join("\n");

function allowed(userId?: number) {
  const raw = process.env.TELEGRAM_ALLOWED_IDS?.trim();

  if (!raw) {
    return true;
  }

  const ids = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return userId !== undefined && ids.includes(String(userId));
}

function absolute(path: string, base: string) {
  return /^https?:\/\//i.test(path) ? path : `${base}${path}`;
}

function linkFor(url: string) {
  return url.includes("/api/download?") ? `${url}&d=1` : url;
}

function extOf(name: string) {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

function mimeOf(type: string, ext: string) {
  if (/^(video|image|audio)\//.test(type)) {
    return type;
  }

  return MIME[ext.toLowerCase()] ?? "application/octet-stream";
}

function isMulti(result: MediaResult) {
  return (
    (result.platform === "instagram" || result.platform === "threads") &&
    result.videos.length > 1
  );
}

function captionOf(result: MediaResult, withBody = true) {
  const platform = getPlatform(result.platform).name;
  const owner = result.author?.username
    ? `@${result.author.username}`
    : result.author?.name;
  const head = [platform, owner].filter(Boolean).join(" · ");

  if (!withBody) {
    return head;
  }

  const body = (result.caption ?? "").trim();
  const text = body.length > 700 ? `${body.slice(0, 700)}…` : body;

  return text ? `${head}\n\n${text}` : head;
}

function errorText(error: unknown) {
  if (error instanceof AppError) {
    return error.message;
  }

  return "Gagal memproses link. Coba lagi sebentar lagi.";
}

async function grab(path: string, base: string): Promise<Grabbed> {
  const url = absolute(path, base);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "follow",
      headers: { "User-Agent": USER_AGENT },
    });

    if (!response.ok || !response.body) {
      await response.body?.cancel().catch(() => undefined);

      return { ok: false, url };
    }

    const length = Number(response.headers.get("content-length"));

    if (Number.isFinite(length) && length > FILE_LIMIT) {
      await response.body.cancel().catch(() => undefined);

      return { ok: false, url };
    }

    const data = await response.arrayBuffer();

    if (data.byteLength > FILE_LIMIT) {
      return { ok: false, url };
    }

    const type = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();

    return { ok: true, data, type };
  } catch {
    return { ok: false, url };
  }
}

async function fetchLink(path: string, base: string): Promise<LinkResult> {
  const fallback = "Gagal membuat link unduhan YouTube.";

  try {
    const response = await fetch(absolute(path, base), { cache: "no-store" });
    const body: unknown = await response.json().catch(() => null);
    const record =
      typeof body === "object" && body !== null
        ? (body as { url?: unknown; error?: unknown })
        : null;

    if (response.ok && typeof record?.url === "string") {
      return { ok: true, url: record.url };
    }

    return {
      ok: false,
      error: typeof record?.error === "string" ? record.error : fallback,
    };
  } catch {
    return { ok: false, error: fallback };
  }
}

async function sendBatch(ctx: Ctx, batch: GroupItem[], caption?: string) {
  if (batch.length > 1) {
    try {
      await sendGroup(ctx.chatId, batch, caption, ctx.replyTo);

      return;
    } catch (error) {
      console.error("[telegram] group", error);
    }
  }

  for (let index = 0; index < batch.length; index += 1) {
    await sendFile(ctx.chatId, batch[index], {
      caption: index === 0 ? caption : undefined,
      replyTo: ctx.replyTo,
    });
  }
}

function albumItems(result: MediaResult): Item[] {
  if (result.photos.length > 0) {
    return result.photos.map((photo): Item => {
      const video = Boolean(photo.isVideo) || photo.ext.toLowerCase() === "mp4";

      return {
        kind: video ? "video" : "photo",
        url: photo.url,
        name: fileName(result, video ? "mp4" : photo.ext, photo.id),
      };
    });
  }

  return result.videos.map(
    (video, index): Item => ({
      kind: "video",
      url: video.url,
      name: fileName(result, "mp4", String(index + 1)),
    })
  );
}

async function sendAlbum(ctx: Ctx, result: MediaResult, caption: string) {
  const items = albumItems(result);
  const skipped: string[] = [];
  let batch: GroupItem[] = [];
  let bytes = 0;
  let first = true;

  const flush = async () => {
    if (batch.length === 0) {
      return;
    }

    const current = batch;
    const note = first ? caption : undefined;

    batch = [];
    bytes = 0;
    first = false;

    await sendBatch(ctx, current, note);
  };

  for (const item of items) {
    const got = await grab(item.url, ctx.base);

    if (!got.ok) {
      skipped.push(linkFor(got.url));
      continue;
    }

    if (batch.length >= GROUP_SIZE || bytes + got.data.byteLength > GROUP_LIMIT) {
      await flush();
    }

    batch.push({
      kind: item.kind,
      data: got.data,
      type: mimeOf(got.type, extOf(item.name)),
      name: item.name,
    });

    bytes += got.data.byteLength;
  }

  await flush();

  if (skipped.length > 0) {
    await sendText(
      ctx.chatId,
      `Beberapa file tidak bisa dikirim lewat Telegram (maksimal 50 MB atau gagal diambil). Unduh lewat tautan ini, berlaku 25 menit:\n\n${skipped.join("\n")}`,
      ctx.replyTo
    );
  }

  if (!result.slideshowUrl) {
    return;
  }

  const slideshow = await grab(result.slideshowUrl, ctx.base);

  if (!slideshow.ok) {
    await sendText(
      ctx.chatId,
      `Slideshow tidak bisa dikirim lewat Telegram. Unduh lewat tautan ini, berlaku 25 menit:\n${slideshow.url}`,
      ctx.replyTo
    );

    return;
  }

  await sendFile(
    ctx.chatId,
    {
      kind: "video",
      data: slideshow.data,
      type: "video/mp4",
      name: fileName(result, "mp4", "slideshow"),
    },
    { replyTo: ctx.replyTo }
  );
}

async function sendBest(ctx: Ctx, result: MediaResult, caption: string) {
  const candidates = [...result.videos].sort(
    (a, b) => (b.height ?? 0) - (a.height ?? 0)
  );

  for (const quality of candidates) {
    const got = await grab(quality.url, ctx.base);

    if (!got.ok) {
      continue;
    }

    await sendFile(
      ctx.chatId,
      {
        kind: "video",
        data: got.data,
        type: mimeOf(got.type, "mp4"),
        name: fileName(result, "mp4"),
      },
      { caption, duration: result.durationSeconds, replyTo: ctx.replyTo }
    );

    return;
  }

  await sendText(
    ctx.chatId,
    `Video tidak bisa dikirim lewat Telegram (maksimal 50 MB atau gagal diambil). Unduh lewat tautan ini, berlaku 25 menit:\n${linkFor(absolute(candidates[0].url, ctx.base))}`,
    ctx.replyTo
  );
}

async function sendAudio(ctx: Ctx, result: MediaResult, caption: string) {
  const audio = result.audio;

  if (!audio) {
    await sendText(ctx.chatId, "Audio tidak tersedia untuk link ini.", ctx.replyTo);

    return;
  }

  const got = await grab(audio.url, ctx.base);

  if (!got.ok) {
    await sendText(
      ctx.chatId,
      `Audio tidak bisa dikirim lewat Telegram (maksimal 50 MB atau gagal diambil). Unduh lewat tautan ini, berlaku 25 menit:\n${linkFor(got.url)}`,
      ctx.replyTo
    );

    return;
  }

  await sendFile(
    ctx.chatId,
    {
      kind: "audio",
      data: got.data,
      type: "audio/mpeg",
      name: fileName(result, "mp3"),
    },
    {
      caption,
      duration: result.durationSeconds,
      title: audio.title,
      performer: audio.artist,
      replyTo: ctx.replyTo,
    }
  );
}

async function sendYoutube(ctx: Ctx, result: MediaResult, text: string) {
  const rest = text.replace(/https?:\/\/\S+/gi, " ");

  if (/\bmp3\b/i.test(rest)) {
    await sendAudio(ctx, result, captionOf(result, false));

    return;
  }

  const asked = rest.match(/\b(1080|720|480|360|240)p\b/i)?.[0].toLowerCase();
  const wanted = asked ?? process.env.TELEGRAM_YT_QUALITY?.trim() ?? "480p";
  const video =
    result.videos.find((item) => item.id === wanted) ?? result.videos[0];

  if (!video) {
    await sendText(ctx.chatId, "Video YouTube ini tidak tersedia.", ctx.replyTo);

    return;
  }

  const link = await fetchLink(video.url, ctx.base);

  if (!link.ok) {
    await sendText(ctx.chatId, link.error, ctx.replyTo);

    return;
  }

  const got = await grab(link.url, ctx.base);

  if (!got.ok) {
    await sendText(
      ctx.chatId,
      `Video ${video.id} tidak bisa dikirim lewat Telegram (maksimal 50 MB atau gagal diambil). Coba kirim ulang link dengan kualitas lebih rendah, misalnya 360p, atau unduh lewat tautan ini:\n${link.url}`,
      ctx.replyTo
    );

    return;
  }

  await sendFile(
    ctx.chatId,
    {
      kind: "video",
      data: got.data,
      type: mimeOf(got.type, "mp4"),
      name: fileName(result, "mp4", video.id),
    },
    {
      caption: captionOf(result),
      duration: result.durationSeconds,
      replyTo: ctx.replyTo,
    }
  );
}

async function deliver(ctx: Ctx, result: MediaResult, text: string) {
  if (result.platform === "youtube") {
    await sendYoutube(ctx, result, text);

    return;
  }

  if (result.kind === "audio" && result.audio) {
    await sendAudio(ctx, result, captionOf(result));

    return;
  }

  if (result.photos.length > 0 || isMulti(result)) {
    await sendAlbum(ctx, result, captionOf(result));

    return;
  }

  if (result.videos.length > 0) {
    await sendBest(ctx, result, captionOf(result));

    return;
  }

  await sendText(
    ctx.chatId,
    "Tidak ada media yang bisa dikirim dari link ini.",
    ctx.replyTo
  );
}

export async function handleUpdate(update: TgUpdate, base: string) {
  const message = update.message;

  if (!message) {
    return;
  }

  const chatId = message.chat.id;
  const replyTo = message.message_id;
  const text = (message.text ?? message.caption ?? "").trim();

  if (!text) {
    return;
  }

  if (/^\/(start|help)(@\w+)?(\s|$)/i.test(text)) {
    await sendText(chatId, HELP);

    return;
  }

  if (!allowed(message.from?.id)) {
    await sendText(
      chatId,
      `Bot ini privat. ID kamu: ${message.from?.id ?? "-"}`,
      replyTo
    );

    return;
  }

  const detected = detectInput(text);

  if (!detected) {
    if (message.chat.type === "private") {
      await sendText(
        chatId,
        "Kirim link TikTok, Instagram, YouTube, X, Threads, Pinterest, atau Spotify.",
        replyTo
      );
    }

    return;
  }

  let progress: number | undefined;

  try {
    const wait = await sendText(chatId, "Memproses link...", replyTo);

    progress = wait.message_id;

    await sendAction(chatId, "upload_video").catch(() => undefined);

    const result = await getProvider(detected.platform)(detected);

    await deliver({ chatId, replyTo, base }, result, text);
  } catch (error) {
    console.error("[telegram]", error);

    await sendText(chatId, errorText(error), replyTo).catch(() => undefined);
  } finally {
    if (progress !== undefined) {
      await removeMessage(chatId, progress).catch(() => undefined);
    }
  }
}
