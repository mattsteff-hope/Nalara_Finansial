import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const authFlow: Dict = {
  // Shared auth validation and fallback errors.
  "authFlow.error.invalidInput": { en: "Invalid input.", id: "Masukan tidak valid." },
  "authFlow.error.emailInvalid": { en: "Enter a valid email address.", id: "Masukkan alamat email yang valid." },
  "authFlow.error.passwordRequired": { en: "Password is required.", id: "Kata sandi wajib diisi." },
  "authFlow.error.passwordTooShort": {
    en: "Password must be at least 8 characters.",
    id: "Kata sandi minimal 8 karakter.",
  },
  "authFlow.error.nameRequired": { en: "Your name is required.", id: "Nama Anda wajib diisi." },
  "authFlow.error.companyNameTooShort": {
    en: "Company name must be at least 2 characters.",
    id: "Nama perusahaan minimal 2 karakter.",
  },
  "authFlow.error.autoSignInFailed": {
    en: "Account created, but automatic sign-in failed. Please sign in manually.",
    id: "Akun berhasil dibuat, tetapi masuk otomatis gagal. Silakan masuk secara manual.",
  },
  "authFlow.error.autoSignInAfterResetFailed": {
    en: "Password updated, but automatic sign-in failed. Please sign in manually.",
    id: "Kata sandi berhasil diperbarui, tetapi masuk otomatis gagal. Silakan masuk secara manual.",
  },

  // Login.
  "authFlow.login.invalidCredentials": {
    en: "Invalid email or password.",
    id: "Email atau kata sandi salah.",
  },

  // Sign up.
  "authFlow.signup.emailExists": {
    en: "An account with that email already exists.",
    id: "Akun dengan email tersebut sudah terdaftar.",
  },

  // Password reset request.
  "authFlow.forgot.sent": {
    en: "If an account exists for that email, we've sent a link to reset the password.",
    id: "Jika akun dengan email tersebut ada, kami telah mengirim tautan untuk mengatur ulang kata sandi.",
  },

  // Password reset completion.
  "authFlow.reset.accountNotFound": {
    en: "We couldn't find an account for this reset link.",
    id: "Kami tidak dapat menemukan akun untuk tautan reset ini.",
  },

  // Team invite acceptance.
  "authFlow.invite.emailExists": {
    en: "An account with that email already exists, sign in instead.",
    id: "Akun dengan email tersebut sudah terdaftar, silakan masuk.",
  },
};
