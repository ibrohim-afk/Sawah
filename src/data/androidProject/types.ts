export type AndroidFileCategory = 'Gradle & Konfigurasi' | 'AI & Kamera' | 'Layanan & Notifikasi' | 'Data & Domain' | 'UI Jetpack Compose' | 'Model & Pelatihan';

export interface AndroidProjectFile {
  path: string;
  language: 'kotlin' | 'xml' | 'toml' | 'markdown' | 'python' | 'text';
  category: AndroidFileCategory;
  summary: string;
  content: string;
}
