import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const common: Dict = {
  // ---------- Shared HTTP / server errors ----------
  "errors.unauthorized": { en: "Unauthorized", id: "Tidak diizinkan" },
  "errors.notAuthorized": { en: "Not authorized.", id: "Tidak diizinkan." },
  "errors.notFound": { en: "Not found", id: "Tidak ditemukan" },
  "errors.companyNotFound": { en: "Company not found.", id: "Perusahaan tidak ditemukan." },
  "errors.accountNotLinked": {
    en: "Your account isn't linked to a company.",
    id: "Akun Anda belum tertaut ke perusahaan.",
  },
  "errors.fileMissing": { en: "No file received.", id: "Tidak ada file yang diterima." },
  "errors.fileEmpty": { en: "That file appears to be empty.", id: "File tersebut tampaknya kosong." },
  "errors.fileTooLarge": {
    en: "Files must be {maxMb} MB or smaller.",
    id: "Ukuran file harus {maxMb} MB atau lebih kecil.",
  },
  "errors.attachmentTargetInvalid": {
    en: "Invalid attachment target.",
    id: "Target lampiran tidak valid.",
  },
  "errors.attachmentTargetNotFound": {
    en: "Attachment target not found.",
    id: "Target lampiran tidak ditemukan.",
  },
  "errors.uploadFailed": { en: "Could not upload this file.", id: "File ini tidak dapat diunggah." },
  "errors.backupForbidden": {
    en: "Only a Client Admin can download a backup.",
    id: "Hanya Admin Klien yang dapat mengunduh cadangan.",
  },
  "errors.backupDatabaseMissing": {
    en: "Backup isn't available right now.",
    id: "Cadangan belum tersedia saat ini.",
  },
  "errors.backupFailed": {
    en: "Backup failed. Please try again.",
    id: "Pencadangan gagal. Silakan coba lagi.",
  },

  // ---------- Localized 404 ----------
  "errors.pageNotFoundTitle": { en: "Page not found", id: "Halaman tidak ditemukan" },
  "errors.pageNotFoundBody": {
    en: "We couldn't find that page. It may have been moved or no longer exists.",
    id: "Kami tidak dapat menemukan halaman tersebut. Halaman mungkin sudah dipindahkan atau tidak lagi tersedia.",
  },
  "errors.backToDashboard": { en: "Back to dashboard", id: "Kembali ke ringkasan" },
};
