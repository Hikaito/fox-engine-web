import type { Folder, ImageId, Layer, Node } from "../document/nodes";
import { imageKey } from "../document/sources";

export type Bitmaps = Map<ImageId, ImageBitmap>;

//#region internal operations
// generate empty canvas
function blank(w: number, h: number) {
  const canvas = new OffscreenCanvas(w, h);
  return { canvas, ctx: canvas.getContext("2d")! };
}

// generate image on empty canvas from raw data
function layerRaster(layer: Layer, images: Bitmaps, w: number, h: number) {
  const { canvas, ctx } = blank(w, h);
  const bitmap = images.get(imageKey(layer));
  if (!bitmap) return canvas;
  ctx.drawImage(bitmap, 0, 0);
  if (layer.color !== null) {
    // Recolor the opaque pixels, keeping their transparency.
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = `#${(layer.color & 0xffffff).toString(16).padStart(6, "0")}`;
    ctx.fillRect(0, 0, w, h);
  }
  return canvas;
}
//#endregion

//#region generate composited image
export function composite(folder: Folder, images: Bitmaps, w: number, h: number): OffscreenCanvas {
  const out = blank(w, h);
  // A "base" is an unclipped node; clipped nodes above it only show where it does.
  let base: { canvas: OffscreenCanvas; node: Node } | null = null;

  const paint = (target: OffscreenCanvasRenderingContext2D, source: OffscreenCanvas, alpha: number) => {
    target.globalAlpha = alpha;
    target.drawImage(source, 0, 0);
    target.globalAlpha = 1;
  };
  const flush = () => {
    if (base?.node.visible) paint(out.ctx, base.canvas, base.node.alpha);
  };
  const raster = (node: Node) => {
    if (node.type === "layer") return layerRaster(node, images, w, h);
    const canvas = composite(node, images, w, h);
    const mask = node.clipImage && images.get(imageKey(node.clipImage));
    if (mask) {
      const ctx = canvas.getContext("2d")!;
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = "source-over";
    }
    return canvas;
  };

  for (const node of [...folder.children].reverse()) {
    if (node.clip && base) {
      if (!node.visible) continue;
      const ctx = base.canvas.getContext("2d")!;
      ctx.globalCompositeOperation = "source-atop";
      paint(ctx, raster(node), node.alpha);
      ctx.globalCompositeOperation = "source-over";
    } else {
      flush();
      base = { canvas: raster(node), node };
    }
  }
  flush();
  return out.canvas;
}

// generate full image from document root
export function render(canvas: HTMLCanvasElement, root: Folder, images: Bitmaps) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (canvas.width && canvas.height) ctx.drawImage(composite(root, images, canvas.width, canvas.height), 0, 0);
}
//#endregion
