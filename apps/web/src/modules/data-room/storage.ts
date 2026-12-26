import { randomUUID } from "node:crypto";

export const MAX_DOCUMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB hard cap

export const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

/**
 * Generates an unguessable quarantine object key inside Cloudflare R2.
 * Never incorporates user-supplied filenames (prevents path traversal).
 */
export function buildQuarantineObjectKey(listingId: string): string {
  return `quarantine/${listingId}/${randomUUID()}`;
}

export function buildCleanObjectKey(listingId: string, docId: string): string {
  return `listings/${listingId}/${docId}`;
}

/**
 * Validates basic magic-byte signatures so disguised executables/HTML cannot
 * bypass Content-Type checks.
 */
export function validateFileMagicBytes(
  mimeType: string,
  headerBytes: Uint8Array,
): boolean {
  if (headerBytes.length < 4) return mimeType === "text/csv";

  switch (mimeType) {
    case "application/pdf":
      // %PDF
      return (
        headerBytes[0] === 0x25 &&
        headerBytes[1] === 0x50 &&
        headerBytes[2] === 0x44 &&
        headerBytes[3] === 0x46
      );
    case "image/png":
      return (
        headerBytes[0] === 0x89 &&
        headerBytes[1] === 0x50 &&
        headerBytes[2] === 0x4e &&
        headerBytes[3] === 0x47
      );
    case "image/jpeg":
      return headerBytes[0] === 0xff && headerBytes[1] === 0xd8 && headerBytes[2] === 0xff;
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      // ZIP header (PK\x03\x04)
      return headerBytes[0] === 0x50 && headerBytes[1] === 0x4b && headerBytes[2] === 0x03 && headerBytes[3] === 0x04;
    case "text/csv": {
      // Reject obvious HTML/script starts inside CSV uploads
      const sample = new TextDecoder("utf-8", { fatal: false })
        .decode(headerBytes.slice(0, 64))
        .trimStart()
        .toLowerCase();
      return !sample.startsWith("<!doctype") && !sample.startsWith("<html") && !sample.startsWith("<script");
    }
    default:
      return false;
  }
}

export function canDownloadDocument(doc: {
  scanStatus: string;
  deletedAt: string | null;
  isOwner: boolean;
  hasApprovedNda: boolean;
  accessLevel: "approved_nda" | "final_offer_only" | "admin_review_only";
}): boolean {
  if (doc.deletedAt !== null) return false;
  if (doc.scanStatus !== "clean") return false;
  if (doc.isOwner) return true;
  if (doc.accessLevel === "approved_nda") return doc.hasApprovedNda;
  return false;
}
