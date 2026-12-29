import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen } from 'lucide-react';
import {
  ALL_ANDROID_FILES,
  downloadAndroidProjectZip,
  type AndroidFileCategory,
} from '../data/androidProject';

const CATEGORY_ORDER: AndroidFileCategory[] = [
  'AI & Kamera',
  'Layanan & Notifikasi',
  'Data & Domain',
  'UI Jetpack Compose',
  'Gradle & Konfigurasi',
  'Model & Pelatihan',
];

export function CodeExplorerView() {
  const [selectedPath, setSelectedPath] = useState(
    'app/src/main/java/com/sawahguard/ai/service/BirdMonitoringService.kt'
  );
  const [activeCategory, setActiveCategory] = useState<'Semua' | AndroidFileCategory>('Semua');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const selectedFile = useMemo(
    () => ALL_ANDROID_FILES.find((f) => f.path === selectedPath) ?? ALL_ANDROID_FILES[0],
    [selectedPath]
  );

  const visibleFiles = useMemo(() => {
    if (activeCategory === 'Semua') return ALL_ANDROID_FILES;
    return ALL_ANDROID_FILES.filter((f) => f.category === activeCategory);
  }, [activeCategory]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      await downloadAndroidProjectZip();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#DCE4DD] pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#142018] md:text-3xl">
            Kode Proyek Android Studio Lengkap
          </h1>
          <p className="mt-1.5 text-sm text-[#4A5D50]">
            {ALL_ANDROID_FILES.length} file siap pakai: Kotlin, Jetpack Compose Material 3, CameraX, LiteRT (TFLite), Foreground Service, Room DB, DataStore, dan script pelatihan YOLO.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={downloading}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#14532D] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {downloading ? 'Menyiapkan ZIP...' : 'Unduh Proyek ZIP'}
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        {(['Semua', ...CATEGORY_ORDER] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeCategory === cat
                ? 'bg-[#14532D] text-white'
                : 'border border-[#D5E0D7] bg-white text-[#384D3E] hover:bg-[#EFF4F0]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Explorer Split */}
      <div className="grid gap-5 lg:grid-cols-[310px_minmax(0,1fr)]">
        {/* File Tree */}
        <aside className="max-h-[640px] overflow-y-auto rounded-xl border border-[#DCE4DD] bg-white p-2">
          <div className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#526558]">
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SawahGuardAI/</span>
          </div>
          <div className="space-y-0.5">
            {visibleFiles.map((file) => {
              const fileName = file.path.split('/').pop() ?? file.path;
              const isSelected = file.path === selectedFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#E6F4EA] text-[#14532D]'
                      : 'text-[#2C3E31] hover:bg-[#F3F7F4]'
                  }`}
                >
                  <FileCode2
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isSelected ? 'text-[#14532D]' : 'text-[#6A7E70]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs font-semibold">{fileName}</p>
                    <p className="truncate text-[11px] text-[#607365]">{file.category}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Source Viewer */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#1E2E23] bg-[#0F1C14]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#223528] bg-[#132419] px-4 py-3 text-white">
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-semibold text-[#BBF7D0]">
                {selectedFile.path}
              </p>
              <p className="mt-0.5 text-[11px] text-white/70">{selectedFile.summary}</p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#86EFAC]" aria-hidden="true" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Salin Kode
                </>
              )}
            </button>
          </div>
          <pre className="code-scroll max-h-[560px] overflow-auto p-4 font-mono text-[12px] leading-relaxed text-[#E7F3EA]">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
