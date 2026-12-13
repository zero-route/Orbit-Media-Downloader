const API = "https://api.telegram.org";

export const FILE_LIMIT = 49 * 1024 * 1024;

export type FileKind = "video" | "photo" | "audio" | "document";

export type FilePayload = {
  kind: FileKind;
  data: ArrayBuffer;
  type: string;
  name: string;
};

export type FileExtra = {
  caption?: string;
  duration?: number;
  title?: string;
  performer?: string;
  replyTo?: number;
};

export type GroupItem = {
  kind: "photo" | "video";
  data: ArrayBuffer;
  type: string;
  name: string;
};

type Envelope<T> =
  | { ok: true; result: T }
  | { ok: false; description?: string };

const METHODS: Record<FileKind, string> = {
  video: "sendVideo",
  photo: "sendPhoto",
  audio: "sendAudio",
  document: "sendDocument",
};

function token() {
  const value = process.env.TELEGRAM_BOT_TOKEN?.trim();

  if (!value) {
    throw new Error("TELEGRAM_BOT_TOKEN belum dikonfigurasi di environment.");
  }

  return value;
}

async function call<T>(
  method: string,
  body: FormData | Record<string, unknown>
): Promise<T> {
  const isForm = body instanceof FormData;

  const response = await fetch(`${API}/bot${token()}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
    cache: "no-store",
  });

  const json = (await response.json().catch(() => null)) as Envelope<T> | null;

  if (!response.ok || !json || !json.ok) {
    const reason = json && !json.ok ? json.description : undefined;

    throw new Error(reason ?? `Telegram HTTP ${response.status}`);
  }

  return json.result;
}

function replyParams(replyTo?: number) {
  return replyTo
    ? { message_id: replyTo, allow_sending_without_reply: true }
    : undefined;
}

export function sendText(chatId: number, text: string, replyTo?: number) {
  return call<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 4000),
    reply_parameters: replyParams(replyTo),
    link_preview_options: { is_disabled: true },
  });
}

export function sendAction(chatId: number, action: string) {
  return call<boolean>("sendChatAction", { chat_id: chatId, action });
}

export function removeMessage(chatId: number, messageId: number) {
  return call<boolean>("deleteMessage", {
    chat_id: chatId,
    message_id: messageId,
  });
}

function fileForm(chatId: number, file: FilePayload, extra: FileExtra) {
  const form = new FormData();

  form.set("chat_id", String(chatId));
  form.set(file.kind, new Blob([file.data], { type: file.type }), file.name);

  if (extra.caption) {
    form.set("caption", extra.caption.slice(0, 1000));
  }

  const params = replyParams(extra.replyTo);

  if (params) {
    form.set("reply_parameters", JSON.stringify(params));
  }

  if ((file.kind === "video" || file.kind === "audio") && extra.duration) {
    form.set("duration", String(Math.round(extra.duration)));
  }

  if (file.kind === "video") {
    form.set("supports_streaming", "true");
  }

  if (file.kind === "audio") {
    if (extra.title) {
      form.set("title", extra.title.slice(0, 120));
    }

    if (extra.performer) {
      form.set("performer", extra.performer.slice(0, 120));
    }
  }

  return form;
}

export async function sendFile(
  chatId: number,
  file: FilePayload,
  extra: FileExtra = {}
) {
  try {
    return await call<unknown>(
      METHODS[file.kind],
      fileForm(chatId, file, extra)
    );
  } catch (error) {
    if (file.kind === "document") {
      throw error;
    }

    return call<unknown>(
      METHODS.document,
      fileForm(chatId, { ...file, kind: "document" }, extra)
    );
  }
}

export function sendGroup(
  chatId: number,
  items: GroupItem[],
  caption?: string,
  replyTo?: number
) {
  const form = new FormData();

  form.set("chat_id", String(chatId));

  const media = items.map((item, index) => {
    form.set(
      `file${index}`,
      new Blob([item.data], { type: item.type }),
      item.name
    );

    return {
      type: item.kind,
      media: `attach://file${index}`,
      caption: index === 0 && caption ? caption.slice(0, 1000) : undefined,
      supports_streaming: item.kind === "video" ? true : undefined,
    };
  });

  form.set("media", JSON.stringify(media));

  const params = replyParams(replyTo);

  if (params) {
    form.set("reply_parameters", JSON.stringify(params));
  }

  return call<unknown>("sendMediaGroup", form);
}
