export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_LISTING = 3;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface UploadValidationResult {
  valid: boolean;
  detectedMime?: AllowedImageMimeType;
  reason?: string;
}

/**
 * Detects real image format from binary magic bytes (file header signature).
 * Rejects executables (MZ, ELF, Mach-O), scripts, HTML, SVG, PDFs, and
 * corrupted files even if their filename or MIME header claims to be `.jpg`.
 */
export function detectImageMimeFromBytes(
  bytes: Uint8Array
): AllowedImageMimeType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function isSafeFileName(fileName: string): boolean {
  const trimmed = fileName.trim();
  if (!trimmed || trimmed.length > 120) return false;
  if (trimmed.includes("..") || trimmed.includes("/") || trimmed.includes("\\")) {
    return false;
  }
  return /^[a-zA-Z0-9._-]+$/.test(trimmed);
}

/**
 * Validates an uploaded image buffer against size, safe filename, declared MIME,
 * magic-byte content signature, and per-listing image count limit.
 */
export function validateImageUpload(input: {
  bytes: Uint8Array;
  declaredContentType?: string | null;
  fileName?: string | null;
  existingImageCount?: number;
  maxBytes?: number;
  maxImagesPerListing?: number;
}): UploadValidationResult {
  const maxBytes = input.maxBytes ?? MAX_IMAGE_UPLOAD_BYTES;
  const maxImages = input.maxImagesPerListing ?? MAX_IMAGES_PER_LISTING;

  if (typeof input.existingImageCount === "number" && input.existingImageCount >= maxImages) {
    return {
      valid: false,
      reason: `تم تجاوز الحد الأقصى لعدد الصور (${maxImages} صور لكل منشور).`,
    };
  }

  if (input.fileName && !isSafeFileName(input.fileName)) {
    return {
      valid: false,
      reason: "اسم الملف غير صالح أو يحتوي على رموز غير مسموح بها.",
    };
  }

  if (input.bytes.length === 0) {
    return { valid: false, reason: "الملف فارغ أو تالف." };
  }

  if (input.bytes.length > maxBytes) {
    return {
      valid: false,
      reason: `حجم الصورة يتجاوز الحد الأقصى المسموح به (${Math.round(maxBytes / (1024 * 1024))} ميجابايت).`,
    };
  }

  const detected = detectImageMimeFromBytes(input.bytes);
  if (!detected) {
    return {
      valid: false,
      reason: "صيغة الملف غير مدعومة أو محتوى الصورة غير صالح (يُسمح فقط بـ JPEG و PNG و WebP).",
    };
  }

  const declared = input.declaredContentType?.trim().toLowerCase();
  if (declared) {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(declared as AllowedImageMimeType)) {
      return {
        valid: false,
        reason: "نوع الملف المصرّح به غير مسموح به.",
      };
    }
    if (declared !== detected) {
      return {
        valid: false,
        reason: "نوع الملف المصرّح به لا يطابق محتوى الصورة الحقيقي.",
      };
    }
  }

  return {
    valid: true,
    detectedMime: detected,
  };
}
