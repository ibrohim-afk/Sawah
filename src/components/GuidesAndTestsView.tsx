import { useState } from 'react';
import { CheckSquare, Square } from 'lucide-react';
import {
  ANDROID_LIMITATIONS,
  MANDATORY_TEST_SCENARIOS,
  OEM_BATTERY_GUIDES,
} from '../data/testChecklist';

interface GuidesAndTestsViewProps {
  checkedTests: Record<string, boolean>;
  onToggleTest: (id: string) => void;
  onResetChecklist: () => void;
}

export function GuidesAndTestsView({
  checkedTests,
  onToggleTest,
  onResetChecklist,
}: GuidesAndTestsViewProps) {
  const [selectedBrand, setSelectedBrand] = useState(OEM_BATTERY_GUIDES[0].brand);
  const completedCount = MANDATORY_TEST_SCENARIOS.filter((s) => checkedTests[s.id]).length;
  const activeOem =
    OEM_BATTERY_GUIDES.find((g) => g.brand === selectedBrand) ?? OEM_BATTERY_GUIDES[0];

  return (
    <section className="space-y-10">
      {/* Header */}
      <div className="border-b border-[#DCE4DD] pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#142018] md:text-3xl">
          Panduan Model AI, Build APK & Pengujian
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#4A5D50]">
          Dokumentasi teknis jujur untuk menyiapkan model pendeteksi burung pemakan padi yang nyata, mem-build APK di Android Studio, menjaga layanan tidak dimatikan sistem HP, serta menyelesaikan 10 skenario uji wajib.
        </p>
      </div>

      {/* Model & Build Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <article className="rounded-xl border border-[#DCE4DD] bg-white p-6">
          <h2 className="font-display text-lg font-bold text-[#142018]">
            01. Instalasi & Pelatihan Model AI Asli
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4A5D50]">
            SawahGuard AI sengaja tidak menggunakan model palsu. Anda harus melatih atau menyiapkan model YOLO burung sawah lalu meletakkannya di folder <code className="font-mono text-xs">app/src/main/assets/sawahguard_bird.tflite</code>.
          </p>
          <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#2C3E31]">
            <li>
              <strong>1. Kumpulkan dataset lapangan:</strong> Foto burung pipit, bondol, gereja, dan manyar di sawah asli (disarankan 1.500–3.000 gambar + 20% sawah kosong sebagai <em>hard negatives</em>).
            </li>
            <li>
              <strong>2. Jalankan pelatihan & ekspor:</strong> Gunakan script <code className="font-mono text-xs">scripts/train_and_export_yolo.py</code> yang sudah disertakan di dalam proyek ZIP.
            </li>
            <li>
              <strong>3. Verifikasi label kelas:</strong> Pastikan urutan baris di <code className="font-mono text-xs">labels.txt</code> persis sama dengan <code className="font-mono text-xs">data.yaml</code>.
            </li>
            <li>
              <strong>4. Uji akurasi nyata:</strong> Evaluasi nilai mAP50 dan false positive rate di bawah angin, cahaya pagi, siang, dan mendung sebelum dipasang di sawah.
            </li>
          </ol>
        </article>

        <article className="rounded-xl border border-[#DCE4DD] bg-white p-6">
          <h2 className="font-display text-lg font-bold text-[#142018]">
            02. Build & Instal APK ke HP Petani
          </h2>
          <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#2C3E31]">
            <li>
              <strong>1. Unduh ZIP Proyek:</strong> Klik tombol <em>Unduh Proyek ZIP</em> di kanan atas lalu ekstrak foldernya.
            </li>
            <li>
              <strong>2. Buka di Android Studio:</strong> Pilih <em>Open</em> lalu arahkan ke folder <code className="font-mono text-xs">SawahGuardAI</code>. Tunggu Gradle Sync selesai.
            </li>
            <li>
              <strong>3. Build APK:</strong> Pilih menu <em>Build &gt; Build Bundle(s) / APK(s) &gt; Build APK(s)</em>, atau jalankan perintah <code className="font-mono text-xs">./gradlew assembleDebug</code>.
            </li>
            <li>
              <strong>4. Instal di HP Android (8.0+):</strong> Kirim file <code className="font-mono text-xs">app/build/outputs/apk/debug/app-debug.apk</code> ke HP, izinkan instalasi sumber tidak dikenal, lalu berikan izin Kamera & Notifikasi.
            </li>
          </ol>
        </article>
      </div>

      {/* OEM Battery Guide */}
      <div className="rounded-xl border border-[#DCE4DD] bg-white p-6">
        <h2 className="font-display text-lg font-bold text-[#142018]">
          03. Pengaturan Baterai Agar Tidak Ditutup Saat Main Game
        </h2>
        <p className="mt-1.5 text-sm text-[#4A5D50]">
          Produsen HP Android sering mematikan Foreground Service secara agresif ketika fitur Game Booster aktif. Pilih merek HP yang digunakan:
        </p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {OEM_BATTERY_GUIDES.map((guide) => (
            <button
              key={guide.brand}
              type="button"
              onClick={() => setSelectedBrand(guide.brand)}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedBrand === guide.brand
                  ? 'bg-[#14532D] text-white'
                  : 'border border-[#D5E0D7] bg-[#F8FAF8] text-[#384D3E] hover:bg-[#EDF3EE]'
              }`}
            >
              {guide.brand}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-xl bg-[#F5F8F5] p-4">
          <p className="text-xs font-semibold text-[#14532D]">
            {activeOem.brand} · {activeOem.uiName}
          </p>
          <ul className="mt-2.5 space-y-2 text-sm text-[#2C3E31]">
            {activeOem.steps.map((step, i) => (
              <li key={step}>
                {i + 1}. {step}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 10 Mandatory Test Scenarios */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#142018]">
              04. Checklist 10 Skenario Pengujian Wajib
            </h2>
            <p className="mt-1 text-sm text-[#4A5D50] tabular-nums">
              Progres pengujian perangkat asli: <strong className="text-[#14532D]">{completedCount} / {MANDATORY_TEST_SCENARIOS.length}</strong> selesai.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetChecklist}
            className="min-h-[38px] rounded-lg border border-[#CFDAD1] bg-white px-3.5 text-xs font-semibold text-[#4A5D50] transition-colors hover:bg-[#EFF4F0]"
          >
            Reset Checklist
          </button>
        </div>

        <div className="divide-y divide-[#E2EAE3] rounded-xl border border-[#DCE4DD] bg-white">
          {MANDATORY_TEST_SCENARIOS.map((scenario, idx) => {
            const done = Boolean(checkedTests[scenario.id]);
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => onToggleTest(scenario.id)}
                className="flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-[#F7FAF7]"
              >
                {done ? (
                  <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" aria-hidden="true" />
                ) : (
                  <Square className="mt-0.5 h-5 w-5 shrink-0 text-[#8B9D90]" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-semibold ${
                      done ? 'text-[#5D7062] line-through' : 'text-[#142018]'
                    }`}
                  >
                    {idx + 1}. {scenario.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A5D50]">
                    <strong>Langkah:</strong> {scenario.steps}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#15803D]">
                    <strong>Target:</strong> {scenario.expectedResult}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Limitations Table */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-[#142018]">
          05. Daftar Keterbatasan Nyata & Solusi Jujur
        </h2>
        <div className="overflow-x-auto rounded-xl border border-[#DCE4DD] bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E1E9E2] bg-[#F5F8F5] text-xs font-semibold text-[#4A5D50]">
                <th className="w-[24%] px-4 py-3">Keterbatasan</th>
                <th className="w-[38%] px-4 py-3">Kondisi Nyata di Android</th>
                <th className="w-[38%] px-4 py-3">Solusi yang Diterapkan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9F0EA]">
              {ANDROID_LIMITATIONS.map((row) => (
                <tr key={row.title} className="align-top">
                  <td className="px-4 py-3.5 font-semibold text-[#142018]">{row.title}</td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed text-[#4A5D50]">
                    {row.honestReality}
                  </td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed text-[#1F4A2E]">
                    {row.solution}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
