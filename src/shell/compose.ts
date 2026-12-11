/** 背景の絵の上にミニマップを重ねた PNG を作る(rotate=true なら 180 度回す)(Electron のブラウザの canvas を使う)。T-0345 */
const load = async (data: ArrayBuffer): Promise<ImageBitmap> => createImageBitmap(new Blob([data]));

export async function composeBackgroundPng(background: ArrayBuffer | null, icon: ArrayBuffer, rotate = false, size = 1024): Promise<ArrayBuffer> {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas が使えません");
  if (rotate) {
    // 防衛用: 攻撃用を 180 度回した向き(T-0408)
    ctx.translate(size, size);
    ctx.rotate(Math.PI);
  }
  ctx.fillStyle = "#1b1f27";
  ctx.fillRect(0, 0, size, size);
  if (background) {
    const bg = await load(background);
    const scale = Math.max(size / bg.width, size / bg.height); // 全面を覆う(中央を切り出す)
    ctx.globalAlpha = 0.55;
    ctx.drawImage(bg, (size - bg.width * scale) / 2, (size - bg.height * scale) / 2, bg.width * scale, bg.height * scale);
    ctx.globalAlpha = 1;
  }
  const icon2 = await load(icon);
  const s = (size * 0.92) / Math.max(icon2.width, icon2.height);
  ctx.drawImage(icon2, (size - icon2.width * s) / 2, (size - icon2.height * s) / 2, icon2.width * s, icon2.height * s);
  const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG にできませんでした");
  return blob.arrayBuffer();
}
