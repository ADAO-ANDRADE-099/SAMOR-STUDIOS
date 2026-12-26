import React, { useEffect, useRef, useState } from 'react';
import {
  HardDrive,
  FolderOpen,
  Trash2,
  Download,
  Upload,
  Save,
  Film,
  Cpu,
  WifiOff,
  FileJson,
  Loader2,
  Link2,
  Database,
  FolderOutput,
} from 'lucide-react';
import type {
  CloudLutPreset,
  CloudProjectSummary,
  ProjectState,
} from '../types/studio';
import {
  formatBytes,
  getDeviceStorageEstimate,
  getLocalExportBlob,
  isFileSystemAccessSupported,
  isIndexedDbSupported,
  isServiceWorkerSupported,
  isWebCodecsSupported,
  saveBlobWithPicker,
  type StoredLocalExportSummary,
} from '../engine/localStorageDb';
import { useLanguage } from '../i18n/LanguageContext';

interface LocalVaultPanelProps {
  project: ProjectState;
  savedProjects: CloudProjectSummary[];
  savedLuts: CloudLutPreset[];
  savedExports: StoredLocalExportSummary[];
  missingMediaCount: number;
  loading: boolean;
  onSaveProjectLocal: () => Promise<void>;
  onLoadProjectLocal: (summary: CloudProjectSummary) => void;
  onDeleteProjectLocal: (id: string) => Promise<void>;
  onDeleteLutLocal: (id: string) => Promise<void>;
  onDeleteExportLocal: (id: string) => Promise<void>;
  onExportProjectJson: () => Promise<void>;
  onImportProjectJson: () => Promise<void>;
  onRelinkMediaFiles: (files: FileList) => void;
  onNotify: (msg: string) => void;
}

export const LocalVaultPanel: React.FC<LocalVaultPanelProps> = ({
  project,
  savedProjects,
  savedLuts,
  savedExports,
  missingMediaCount,
  loading,
  onSaveProjectLocal,
  onLoadProjectLocal,
  onDeleteProjectLocal,
  onDeleteLutLocal,
  onDeleteExportLocal,
  onExportProjectJson,
  onImportProjectJson,
  onRelinkMediaFiles,
  onNotify,
}) => {
  const { tr } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [importingJson, setImportingJson] = useState(false);
  const [downloadingExportId, setDownloadingExportId] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<{
    usageBytes: number;
    quotaBytes: number;
    supported: boolean;
  }>({ usageBytes: 0, quotaBytes: 0, supported: false });

  const relinkInputRef = useRef<HTMLInputElement | null>(null);

  const idbOk = isIndexedDbSupported();
  const fsaOk = isFileSystemAccessSupported();
  const webCodecsOk = isWebCodecsSupported();
  const swOk = isServiceWorkerSupported();

  useEffect(() => {
    void getDeviceStorageEstimate().then(setStorageInfo);
  }, [savedProjects.length, savedExports.length, project.clips.length]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveProjectLocal();
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = async () => {
    setExportingJson(true);
    try {
      await onExportProjectJson();
    } finally {
      setExportingJson(false);
    }
  };

  const handleImportJson = async () => {
    setImportingJson(true);
    try {
      await onImportProjectJson();
    } finally {
      setImportingJson(false);
    }
  };

  const handleSaveExportToDisk = async (item: StoredLocalExportSummary) => {
    setDownloadingExportId(item.id);
    try {
      const record = await getLocalExportBlob(item.id);
      if (!record) {
        onNotify(tr('Arquivo não encontrado na memória local.', 'File not found in local memory.'));
        return;
      }
      const ext = item.fileName.split('.').pop() || 'webm';
      const outcome = await saveBlobWithPicker(
        record.blob,
        item.fileName,
        `Vídeo (.${ext})`,
        item.mimeType || 'video/webm',
        [`.${ext}`]
      );
      if (outcome === 'saved-picker') {
        onNotify(tr(`"${item.fileName}" salvo na pasta escolhida.`, `"${item.fileName}" saved to chosen folder.`));
      } else if (outcome === 'downloaded') {
        onNotify(tr(`Download de "${item.fileName}" iniciado.`, `Download of "${item.fileName}" started.`));
      }
    } finally {
      setDownloadingExportId(null);
    }
  };

  const usagePercent =
    storageInfo.quotaBytes > 0
      ? Math.min(100, (storageInfo.usageBytes / storageInfo.quotaBytes) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Transferência entre PC e Celular (.json) */}
      <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#ECEEF2] flex items-center gap-2">
              <FileJson className="w-4 h-4 text-[#E58E26]" />
              {tr('Transferir Projeto entre PC e Celular', 'Transfer Project Between PC & Mobile')}
            </h3>
            <p className="text-xs text-[#8B929E] mt-0.5">
              {tr(
                'Gera um arquivo .json leve com cortes, keyframes, legendas, transições e cores para enviar via WhatsApp ou cabo USB.',
                'Creates a lightweight .json file with cuts, keyframes, subtitles, transitions, and color grades for WhatsApp or USB transfer.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingJson}
            onClick={() => void handleExportJson()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {exportingJson ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {tr('Exportar Projeto (.json)', 'Export Project (.json)')}
          </button>

          <button
            type="button"
            disabled={importingJson}
            onClick={() => void handleImportJson()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E222A] hover:bg-[#272C37] border border-[#2F3542] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
          >
            {importingJson ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-[#E58E26]" />
            )}
            {tr('Importar Projeto (.json)', 'Import Project (.json)')}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E222A] hover:bg-[#272C37] border border-[#2F3542] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5 text-[#34D399]" />
            )}
            {tr('Salvar Cópia no Dispositivo', 'Save Copy on Device')}
          </button>
        </div>

        {missingMediaCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#231B12] border border-[#E58E26]/40 text-xs">
            <div className="flex items-center gap-2 text-[#F5C57B]">
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {tr(
                  `${missingMediaCount} clipe(s) importado(s) aguardam revinculação dos arquivos locais neste dispositivo.`,
                  `${missingMediaCount} imported clip(s) need local media files relinked on this device.`
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => relinkInputRef.current?.click()}
              className="px-2.5 py-1 rounded bg-[#E58E26] text-[#111214] font-semibold hover:bg-[#F09A32] whitespace-nowrap"
            >
              {tr('Revincular Vídeos / Áudios', 'Relink Videos / Audio')}
            </button>
            <input
              ref={relinkInputRef}
              type="file"
              multiple
              accept="video/*,image/*,audio/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onRelinkMediaFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
          </div>
        )}
      </div>

      {/* Armazenamento 100% Local & Recursos do Navegador */}
      <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-[#E58E26]" />
            <h4 className="text-xs font-semibold text-[#ECEEF2]">
              {tr('Memória Local do Dispositivo (Zero Servidor)', 'Device Local Storage (Zero Server)')}
            </h4>
          </div>
          {storageInfo.supported && (
            <span className="text-[11px] font-mono tabular-nums text-[#8B929E]">
              {formatBytes(storageInfo.usageBytes)} / {formatBytes(storageInfo.quotaBytes)}
            </span>
          )}
        </div>

        {storageInfo.supported && (
          <div className="w-full h-1.5 rounded-full bg-[#101114] overflow-hidden border border-[#22252C]">
            <div
              className="h-full bg-[#E58E26] transition-all duration-300"
              style={{ width: `${Math.max(storageInfo.usageBytes > 0 ? 1.5 : 0, usagePercent)}%` }}
            />
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div className="p-2 rounded bg-[#111215] border border-[#22252C] space-y-0.5">
            <div className="flex items-center gap-1.5 text-[#ECEEF2] font-medium">
              <Database className="w-3 h-3 text-[#34D399]" />
              IndexedDB
            </div>
            <div className="text-[#8B929E]">
              {idbOk ? tr('Ativo (local)', 'Active (local)') : tr('Indisponível', 'Unavailable')}
            </div>
          </div>

          <div className="p-2 rounded bg-[#111215] border border-[#22252C] space-y-0.5">
            <div className="flex items-center gap-1.5 text-[#ECEEF2] font-medium">
              <FolderOutput className={`w-3 h-3 ${fsaOk ? 'text-[#34D399]' : 'text-[#E58E26]'}`} />
              File System API
            </div>
            <div className="text-[#8B929E]">
              {fsaOk ? tr('Salvar em pasta', 'Save to folder') : tr('Via download', 'Download fallback')}
            </div>
          </div>

          <div className="p-2 rounded bg-[#111215] border border-[#22252C] space-y-0.5">
            <div className="flex items-center gap-1.5 text-[#ECEEF2] font-medium">
              <WifiOff className={`w-3 h-3 ${swOk ? 'text-[#34D399]' : 'text-[#8B929E]'}`} />
              PWA Offline
            </div>
            <div className="text-[#8B929E]">
              {swOk ? tr('Pronto offline', 'Offline ready') : tr('Navegador padrão', 'Standard browser')}
            </div>
          </div>

          <div className="p-2 rounded bg-[#111215] border border-[#22252C] space-y-0.5">
            <div className="flex items-center gap-1.5 text-[#ECEEF2] font-medium">
              <Cpu className={`w-3 h-3 ${webCodecsOk ? 'text-[#34D399]' : 'text-[#E58E26]'}`} />
              WebCodecs
            </div>
            <div className="text-[#8B929E]">
              {webCodecsOk ? tr('Hardware GPU/CPU', 'GPU/CPU hardware') : tr('Motor Canvas/Audio', 'Canvas/Audio engine')}
            </div>
          </div>
        </div>
      </div>

      {/* Projetos Salvos no Dispositivo */}
      <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Projetos Salvos Neste Dispositivo', 'Projects Saved on This Device')}
          </h4>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E58E26]" />}
        </div>

        {savedProjects.length === 0 ? (
          <p className="text-xs text-[#7B828F] py-2">
            {tr(
              'Nenhuma cópia manual salva ainda. Seu rascunho atual é salvo automaticamente no navegador.',
              'No manual snapshots saved yet. Your current draft is auto-saved in this browser.'
            )}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {savedProjects.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 p-2.5 rounded bg-[#111215] border border-[#242830]"
              >
                {item.thumbnailDataUrl ? (
                  <img
                    src={item.thumbnailDataUrl}
                    alt={item.name}
                    className="w-16 h-11 rounded object-cover shrink-0 border border-[#22252C]"
                  />
                ) : (
                  <div className="w-16 h-11 rounded bg-[#181B20] border border-[#22252C] shrink-0" />
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#ECEEF2] truncate">{item.name}</div>
                  <div className="text-[11px] font-mono tabular-nums text-[#8B929E] truncate">
                    {item.aspectRatio} · {item.clipCount} {tr('clipes', 'clips')} ·{' '}
                    {item.totalDuration.toFixed(1)}s
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadProjectLocal(item)}
                    className="p-1.5 rounded bg-[#1E222A] hover:bg-[#E58E26] text-[#CBD5E1] hover:text-[#111214] transition-colors"
                    title={tr('Abrir projeto local', 'Open local project')}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteProjectLocal(item.id)}
                    className="p-1.5 rounded bg-[#1E222A] hover:bg-[#3A1E22] text-[#F87171] transition-colors"
                    title={tr('Excluir projeto local', 'Delete local project')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Vídeos Exportados Salvos na Memória Local */}
      {savedExports.length > 0 && (
        <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-2.5">
          <h4 className="text-xs font-semibold text-[#ECEEF2] flex items-center gap-2">
            <Film className="w-3.5 h-3.5 text-[#E58E26]" />
            {tr('Vídeos Exportados Neste Dispositivo', 'Rendered Videos on This Device')}
          </h4>
          <div className="space-y-2">
            {savedExports.map((exp) => (
              <div
                key={exp.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 rounded bg-[#111215] border border-[#242830]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#ECEEF2] truncate">{exp.fileName}</div>
                  <div className="text-[10px] font-mono tabular-nums text-[#8B929E]">
                    {exp.platform} · {exp.width}×{exp.height} · {formatBytes(exp.sizeBytes)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={downloadingExportId === exp.id}
                    onClick={() => void handleSaveExportToDisk(exp)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E222A] hover:bg-[#E58E26] text-[11px] font-medium text-[#ECEEF2] hover:text-[#111214] transition-colors"
                  >
                    {downloadingExportId === exp.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    {tr('Salvar', 'Save')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteExportLocal(exp.id)}
                    className="p-1.5 rounded bg-[#1E222A] hover:bg-[#3A1E22] text-[#F87171] transition-colors"
                    title={tr('Remover arquivo local', 'Delete local file')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Looks de Cor (LUTs) Locais */}
      {savedLuts.length > 0 && (
        <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-2.5">
          <h4 className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Looks de Cor Salvos Localmente', 'Locally Saved Color Looks')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {savedLuts.map((lut) => (
              <div
                key={lut.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-[#111215] border border-[#242830]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#ECEEF2] truncate">{lut.name}</div>
                  <div className="text-[10px] text-[#8B929E] truncate">{lut.category}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteLutLocal(lut.id)}
                  className="p-1 rounded text-[#8B929E] hover:text-[#F87171]"
                  title={tr('Remover Look', 'Remove Look')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
