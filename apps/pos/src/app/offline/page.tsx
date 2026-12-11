import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5EEE3] px-4 text-[#1C1915] dark:bg-[#1C1915] dark:text-[#F5EEE3]">
      <div className="w-full max-w-sm rounded-2xl border border-black/10 bg-[#FFFDF8] p-6 text-center shadow-sm dark:border-white/10 dark:bg-[#241F1A]">
        <p className="font-heading text-xl font-bold">Sedang offline</p>
        <p className="mt-2 text-sm text-[#5F5951] dark:text-[#C9BDAC]">
          Koneksi internet restoran terputus. Halaman terakhir tetap terbuka; transaksi kasir yang sudah diantrekan
          akan dikirim otomatis saat koneksi kembali.
        </p>
        <Link href="/" className="mt-5 inline-flex rounded-lg bg-[#B24A2F] px-4 py-2 text-sm font-semibold text-white">
          Coba buka POS
        </Link>
      </div>
    </main>
  );
}
