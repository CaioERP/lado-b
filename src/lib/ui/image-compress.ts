import { AVATAR_BUCKET_MAX_BYTES, AVATAR_MAX_UPLOAD_BYTES } from '@/lib/domain/profile';

const AVATAR_SIZE_PX = 256;

export type AvatarCompressResult = { ok: true; blob: Blob } | { ok: false; error: string };

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('invalid_image'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
  });
}

/**
 * Validates, center-crops, resizes to 256x256, and compresses an image file to WebP (~0.8 quality)
 * directly in the browser before uploading to Supabase Storage.
 */
export async function compressAvatarImage(file: File): Promise<AvatarCompressResult> {
  if (!file.type || !file.type.startsWith('image/')) {
    return {
      ok: false,
      error: 'Escolha um arquivo de imagem (JPG, PNG ou WebP).',
    };
  }

  if (file.size > AVATAR_MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Essa imagem é grande demais. Escolha um arquivo de até 10 MB.',
    };
  }

  let img: HTMLImageElement;
  try {
    img = await loadImageElement(file);
  } catch {
    return {
      ok: false,
      error: 'Não foi possível ler essa imagem. Tente outro arquivo JPG, PNG ou WebP.',
    };
  }

  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (width === 0 || height === 0) {
    return {
      ok: false,
      error: 'A imagem selecionada parece corrompida. Tente outro arquivo.',
    };
  }

  const side = Math.min(width, height);
  const sx = Math.floor((width - side) / 2);
  const sy = Math.floor((height - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE_PX;
  canvas.height = AVATAR_SIZE_PX;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      ok: false,
      error: 'Seu navegador não conseguiu processar a imagem. Tente novamente.',
    };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);

  let blob = await canvasToBlob(canvas, 0.8);
  if (blob && blob.size > AVATAR_BUCKET_MAX_BYTES) {
    blob = await canvasToBlob(canvas, 0.65);
  }

  if (!blob || blob.type !== 'image/webp') {
    return {
      ok: false,
      error: 'Não foi possível converter a imagem para WebP. Tente outro navegador ou arquivo.',
    };
  }

  if (blob.size > AVATAR_BUCKET_MAX_BYTES) {
    return {
      ok: false,
      error: 'Mesmo comprimida, a imagem ficou acima de 300 KB. Escolha outra foto.',
    };
  }

  return { ok: true, blob };
}
