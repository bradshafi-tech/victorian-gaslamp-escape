import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
// Vite resolves three/examples/jsm → node_modules/three/examples/jsm

declare const __BROKEN_MODELS__: string[];
export const brokenModels = new Set(__BROKEN_MODELS__);
const loader = new GLTFLoader();
const warmed = new Set<string>();

function yieldFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

/** Let the browser paint the loading UI before heavy sync work. */
export async function yieldToPaint(frames = 2) {
  for (let i = 0; i < frames; i++) await yieldFrame();
  await new Promise<void>((r) => setTimeout(r, 0));
}

/**
 * Warm GLB cache for unique room props (capped + concurrent) so Suspense
 * mounts hitch less when the chamber appears.
 */
export async function preloadRoomModels(
  urls: (string | undefined)[],
  opts?: { concurrency?: number; limit?: number; onProgress?: (done: number, total: number) => void }
) {
  const concurrency = opts?.concurrency ?? 6;
  const limit = opts?.limit ?? 36;
  const unique = [...new Set(urls.filter((u): u is string => !!u && /\.(glb|gltf)($|\?)/i.test(u)))].slice(
    0,
    limit
  );
  const pending = unique.filter((u) => !warmed.has(u) && !brokenModels.has(u));
  if (!pending.length) return;

  let cursor = 0;
  let done = 0;
  const total = pending.length;

  const worker = async () => {
    while (cursor < pending.length) {
      const url = pending[cursor++]!;
      try {
        await loader.loadAsync(url);
        warmed.add(url);
      } catch {
        brokenModels.add(url);
      }
      done++;
      opts?.onProgress?.(done, total);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()));
}
