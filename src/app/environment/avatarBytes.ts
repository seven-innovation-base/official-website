export type Character = "chibi" | "pianist";
export type AvatarProgress = (loaded: number, total: number) => void;

type Download = {
  promise: Promise<ArrayBuffer>;
  loaded: number;
  total: number;
  done: boolean;
  listeners: Set<AvatarProgress>;
};

// 按角色缓存下载结果：预取和真正加载共用同一个请求，避免重复下载
const downloads = new Map<Character, Download>();

function notify(entry: Download) {
  for (const listener of entry.listeners) listener(entry.loaded, entry.total);
}

async function readWithProgress(response: Response, entry: Download): Promise<ArrayBuffer> {
  entry.total = Number(response.headers.get("Content-Length")) || 0;
  if (!response.body) {
    const buffer = await response.arrayBuffer();
    entry.loaded = buffer.byteLength;
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      chunks.push(value);
      loaded += value.byteLength;
      entry.loaded = loaded;
      notify(entry);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

export function preloadAvatarBytes(kind: Character, onProgress?: AvatarProgress): Promise<ArrayBuffer> {
  let entry = downloads.get(kind);
  if (!entry) {
    const created: Download = {
      loaded: 0,
      total: 0,
      done: false,
      listeners: new Set(),
      promise: undefined as unknown as Promise<ArrayBuffer>,
    };
    entry = created;
    created.promise = (async () => {
      const response = await fetch("/environment/avatars/" + kind + ".glb");
      if (!response.ok) throw Error("模型读取失败");
      const buffer = await readWithProgress(response, created);
      created.loaded = buffer.byteLength;
      created.total = buffer.byteLength;
      created.done = true;
      notify(created);
      created.listeners.clear();
      return buffer;
    })().catch((error) => {
      // 失败后清掉缓存，允许用户重试
      if (downloads.get(kind) === created) downloads.delete(kind);
      throw error;
    });
    downloads.set(kind, created);
  }
  if (onProgress) {
    if (entry.done) {
      onProgress(entry.loaded, entry.total || entry.loaded);
    } else {
      entry.listeners.add(onProgress);
      if (entry.total > 0 || entry.loaded > 0) onProgress(entry.loaded, entry.total || entry.loaded);
    }
  }
  return entry.promise;
}
