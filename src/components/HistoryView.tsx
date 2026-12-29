import { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import {
  buildHistoryCsv,
  formatIndonesianDateTime,
  type DetectionRecord,
} from '../utils/detectionEngine';

interface HistoryViewProps {
  history: DetectionRecord[];
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
  onGoToSimulator: () => void;
}

export function HistoryView({
  history,
  onDeleteItem,
  onClearAll,
  onGoToSimulator,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'Aplikasi Terbuka' | 'Latar Belakang / Game'>(
    'all'
  );

  const filtered = useMemo(() => {
    return history.filter((item) => {
      if (modeFilter !== 'all' && item.modeWhenDetected !== modeFilter) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        item.label.toLowerCase().includes(q) ||
        item.sceneName.toLowerCase().includes(q) ||
        item.modeWhenDetected.toLowerCase().includes(q)
      );
    });
  }, [history, query, modeFilter]);

  const handleExportCsv = () => {
    const csv = buildHistoryCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'riwayat-deteksi-sawahguard.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#DCE4DD] pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#142018] md:text-3xl">
            Riwayat Deteksi Lokal
          </h1>
          <p className="mt-1.5 text-sm text-[#4A5D50]">
            Mencerminkan skema tabel Room Database (<code className="font-mono text-xs">detections</code>) yang tersimpan offline di HP petani.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#C8D4CA] bg-white px-4 text-xs font-semibold text-[#142018] transition-colors hover:bg-[#EFF4F0] disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={onClearAll}
            disabled={history.length === 0}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#E5C9C9] bg-white px-4 text-xs font-semibold text-[#991B1B] transition-colors hover:bg-[#FEF2F2] disabled:opacity-45 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Hapus Semua
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari jenis burung atau skenario..."
            aria-label="Cari riwayat deteksi"
            className="h-11 w-full rounded-lg border border-[#CFDAD1] bg-white pl-9 pr-3 text-sm text-[#142018] placeholder:text-[#78887D] focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#E9F0EA] p-1">
          {(
            [
              { value: 'all', label: 'Semua' },
              { value: 'Aplikasi Terbuka', label: 'Terbuka' },
              { value: 'Latar Belakang / Game', label: 'Latar Belakang' },
            ] as const
          ).map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setModeFilter(item.value)}
              className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                modeFilter === item.value
                  ? 'bg-white text-[#14532D] shadow-sm'
                  : 'text-[#4A5D50] hover:text-[#142018]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#DCE4DD] bg-white px-6 py-14 text-center">
          <p className="font-display text-base font-bold text-[#142018]">
            {history.length === 0 ? 'Belum ada catatan deteksi burung' : 'Tidak ada hasil yang cocok'}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#526558]">
            {history.length === 0
              ? 'Aktifkan pemantauan di halaman Beranda dan uji skenario kawanan burung untuk melihat bagaimana riwayat tersimpan.'
              : 'Ubah kata kunci pencarian atau pilih filter mode pemantauan lainnya.'}
          </p>
          {history.length === 0 && (
            <button
              type="button"
              onClick={onGoToSimulator}
              className="mt-5 min-h-[44px] rounded-lg bg-[#14532D] px-5 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              Buka Simulasi Pemantauan
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#DCE4DD] bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E1E9E2] bg-[#F5F8F5] text-xs font-semibold text-[#4A5D50]">
                <th className="px-4 py-3">Waktu Deteksi</th>
                <th className="px-4 py-3">Jenis Burung</th>
                <th className="px-4 py-3 text-right">Jumlah</th>
                <th className="px-4 py-3 text-right">Keyakinan</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Notifikasi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9F0EA]">
              {filtered.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-[#F9FBF9]">
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#384D3E]">
                    {formatIndonesianDateTime(item.timestampIso)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-[#142018]">{item.label}</span>
                    <span className="block text-xs text-[#607365]">{item.sceneName}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#142018]">
                    {item.birdCount}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#14532D]">
                    {Math.round(item.confidence * 100)}%
                  </td>
                  <td className="px-4 py-3 text-xs text-[#384D3E]">{item.modeWhenDetected}</td>
                  <td className="px-4 py-3 text-xs text-[#15803D]">
                    {item.notified ? 'Terkirim' : 'Ditahan cooldown'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Hapus catatan ${item.label} pukul ${formatIndonesianDateTime(item.timestampIso)}`}
                      className="inline-flex min-h-[34px] items-center rounded-md px-2.5 text-xs font-medium text-[#991B1B] transition-colors hover:bg-[#FEF2F2]"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
