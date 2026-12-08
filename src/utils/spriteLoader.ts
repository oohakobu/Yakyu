// Loads character JPGs and removes the outer solid white background via border flood-fill,
// preserving white uniforms while optionally preserving the full 3:4 frame alignment
// across multi-frame animations so characters never jump or resize between swing frames.

const spriteCache = new Map<string, HTMLCanvasElement>();
const pendingLoads = new Map<string, Promise<HTMLCanvasElement>>();
const dataUrlCache = new Map<string, string>();
const pendingDataUrls = new Map<string, Promise<string>>();

function removeWhiteBackgroundFloodFill(
  img: HTMLImageElement,
  trimBottomPct: number,
  preserveFrame: boolean,
  removeEnclosedWhite: boolean
): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = w;
  rawCanvas.height = h;
  const rawCtx = rawCanvas.getContext('2d');
  if (!rawCtx || w === 0 || h === 0) return rawCanvas;

  rawCtx.drawImage(img, 0, 0, w, h);
  const imageData = rawCtx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const isNearWhite = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return min >= 224 && max - min <= 26;
  };

  const isPureWhite = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return min >= 248 && max - min <= 10;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfWhite = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (isNearWhite(idx)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfWhite(x, 0);
    pushIfWhite(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfWhite(0, y);
    pushIfWhite(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    data[idx + 3] = 0;

    const x = p % w;
    const y = (p - x) / w;

    if (x > 0) pushIfWhite(x - 1, y);
    if (x < w - 1) pushIfWhite(x + 1, y);
    if (y > 0) pushIfWhite(x, y - 1);
    if (y < h - 1) pushIfWhite(x, y + 1);
  }

  if (removeEnclosedWhite) {
    const compChecked = new Uint8Array(w * h);
    const compQueue = new Int32Array(w * h);

    for (let start = 0; start < w * h; start++) {
      if (visited[start] || compChecked[start]) continue;
      if (!isPureWhite(start * 4)) continue;

      let cHead = 0;
      let cTail = 0;
      compChecked[start] = 1;
      compQueue[cTail++] = start;

      while (cHead < cTail) {
        const p = compQueue[cHead++];
        const x = p % w;
        const y = (p - x) / w;
        const neighbors = [
          x > 0 ? p - 1 : -1,
          x < w - 1 ? p + 1 : -1,
          y > 0 ? p - w : -1,
          y < h - 1 ? p + w : -1,
        ];
        for (let i = 0; i < 4; i++) {
          const np = neighbors[i];
          if (np < 0 || visited[np] || compChecked[np]) continue;
          if (isPureWhite(np * 4)) {
            compChecked[np] = 1;
            compQueue[cTail++] = np;
          }
        }
      }

      if (cTail >= 260) {
        for (let i = 0; i < cTail; i++) {
          const p = compQueue[i];
          visited[p] = 1;
          data[p * 4 + 3] = 0;
        }
      }
    }
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (visited[p]) continue;
      const idx = p * 4;
      const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      if (lum > 185) {
        const hasTransparentNeighbor =
          visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
        if (hasTransparentNeighbor) {
          data[idx + 3] = Math.round(255 * Math.max(0, 1 - (lum - 185) / 70));
        }
      }
    }
  }

  rawCtx.putImageData(imageData, 0, 0);

  if (preserveFrame) {
    return rawCanvas;
  }

  const effectiveMaxYLimit = Math.max(1, Math.floor(h * (1 - trimBottomPct)));
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < effectiveMaxYLimit; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha > 36) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return rawCanvas;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const cropped = document.createElement('canvas');
  cropped.width = cropW;
  cropped.height = cropH;
  const cCtx = cropped.getContext('2d');
  if (cCtx) {
    cCtx.drawImage(rawCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  }
  return cropped;
}

export function loadTransparentSprite(
  src: string,
  trimBottomPct = 0,
  preserveFrame = false,
  removeEnclosedWhite = false
): Promise<HTMLCanvasElement> {
  const key = `${src}|${trimBottomPct}|${preserveFrame ? 1 : 0}|${removeEnclosedWhite ? 1 : 0}`;
  const cached = spriteCache.get(key);
  if (cached) return Promise.resolve(cached);

  const existing = pendingLoads.get(key);
  if (existing) return existing;

  const promise = new Promise<HTMLCanvasElement>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const processed = removeWhiteBackgroundFloodFill(
        img,
        trimBottomPct,
        preserveFrame,
        removeEnclosedWhite
      );
      spriteCache.set(key, processed);
      pendingLoads.delete(key);
      resolve(processed);
    };
    img.onerror = () => {
      const empty = document.createElement('canvas');
      pendingLoads.delete(key);
      resolve(empty);
    };
    img.src = src;
  });

  pendingLoads.set(key, promise);
  return promise;
}

export function getCachedTransparentDataUrl(
  src: string,
  removeEnclosedWhite = true
): string | null {
  const key = `${src}|${removeEnclosedWhite ? 1 : 0}`;
  return dataUrlCache.get(key) ?? null;
}

export function loadTransparentDataUrl(
  src: string,
  removeEnclosedWhite = true
): Promise<string> {
  const key = `${src}|${removeEnclosedWhite ? 1 : 0}`;
  const cached = dataUrlCache.get(key);
  if (cached) return Promise.resolve(cached);

  const existing = pendingDataUrls.get(key);
  if (existing) return existing;

  const promise = loadTransparentSprite(src, 0, false, removeEnclosedWhite).then(
    (canvas) => {
      let url = '';
      if (canvas.width > 0 && canvas.height > 0) {
        try {
          url = canvas.toDataURL('image/png');
        } catch {
          url = src;
        }
      }
      if (url) dataUrlCache.set(key, url);
      pendingDataUrls.delete(key);
      return url || src;
    }
  );

  pendingDataUrls.set(key, promise);
  return promise;
}

export function preloadTransparentDataUrls(
  items: Array<string | { src: string; removeEnclosedWhite?: boolean }>
): void {
  for (const item of items) {
    if (typeof item === 'string') {
      void loadTransparentDataUrl(item, true);
    } else {
      void loadTransparentDataUrl(item.src, item.removeEnclosedWhite ?? true);
    }
  }
}
