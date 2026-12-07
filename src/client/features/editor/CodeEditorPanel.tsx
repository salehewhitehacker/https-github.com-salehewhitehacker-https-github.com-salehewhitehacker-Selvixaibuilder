import React, { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  FileCode2,
  FilePlus2,
  History,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { GeneratedFile, ProjectVersion } from '../../../shared/types/models.ts';
import type { ThemeMode } from '../../hooks/useTheme.ts';

interface CodeEditorPanelProps {
  files: Record<string, GeneratedFile>;
  activeFilePath: string;
  onSelectFile: (path: string) => void;
  onSaveFile: (path: string, content: string, createSnapshot?: boolean) => void;
  onCreateFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
  versions: ProjectVersion[];
  onRestoreVersion: (versionId: string) => void;
  theme: ThemeMode;
  editorFontSize: number;
  editorWordWrap: boolean;
  readOnly?: boolean;
}

function getMonacoLanguage(path: string): string {
  if (path.endsWith('.tsx') || path.endsWith('.ts')) return 'typescript';
  if (path.endsWith('.jsx') || path.endsWith('.js')) return 'javascript';
  if (path.endsWith('.css')) return 'css';
  if (path.endsWith('.html')) return 'html';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.md')) return 'markdown';
  return 'plaintext';
}

export const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({
  files,
  activeFilePath,
  onSelectFile,
  onSaveFile,
  onCreateFile,
  onDeleteFile,
  versions,
  onRestoreVersion,
  theme,
  editorFontSize,
  editorWordWrap,
  readOnly = false,
}) => {
  const filePaths = Object.keys(files).sort((a, b) => a.localeCompare(b));
  const activeFile = files[activeFilePath] ?? files[filePaths[0] ?? ''];

  const [draftContent, setDraftContent] = useState(activeFile?.content ?? '');
  const [isDirty, setIsDirty] = useState(false);
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('src/components/');
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    setDraftContent(activeFile?.content ?? '');
    setIsDirty(false);
  }, [activeFile?.path, activeFile?.content]);

  const handleSave = () => {
    if (!activeFile) return;
    onSaveFile(activeFile.path, draftContent, true);
    setIsDirty(false);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFilePath.trim().replace(/^\/+/, '');
    if (!cleaned || files[cleaned]) return;
    onCreateFile(cleaned);
    onSelectFile(cleaned);
    setCreatingFile(false);
    setNewFilePath('src/components/');
  };

  return (
    <div className="flex h-full bg-white dark:bg-[#070E21] relative overflow-hidden">
      {/* File Explorer */}
      <div className="w-52 sm:w-56 border-r border-slate-200 dark:border-slate-800/80 flex flex-col shrink-0 bg-slate-50/70 dark:bg-[#060D1E]">
        <div className="h-10 px-3 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between shrink-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Explorer
          </span>
          <div className="flex items-center gap-1">
            {!readOnly && (
              <button
                onClick={() => setCreatingFile((v) => !v)}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title="New file"
                aria-label="New file"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setHistoryOpen((v) => !v)}
              className={`p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors ${
                historyOpen
                  ? 'text-orange-600 dark:text-orange-400 bg-orange-500/10'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title="Version history"
              aria-label="Version history"
            >
              <History className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {creatingFile && (
          <form onSubmit={handleCreateSubmit} className="p-2 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
            <input
              autoFocus
              value={newFilePath}
              onChange={(e) => setNewFilePath(e.target.value)}
              placeholder="src/components/Card.tsx"
              className="w-full px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B152E] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => setCreatingFile(false)}
                className="px-2 py-0.5 text-[11px] text-slate-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2 py-0.5 text-[11px] font-semibold bg-orange-600 text-white rounded"
              >
                Add
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 overflow-y-auto py-1.5 px-1.5 space-y-0.5">
          {filePaths.map((filePath) => {
            const isSelected = activeFile?.path === filePath;
            return (
              <div
                key={filePath}
                className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded-md text-xs font-mono cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#0B1F4A] text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                }`}
                onClick={() => onSelectFile(filePath)}
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <FileCode2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-orange-400' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{filePath}</span>
                </span>
                {!readOnly && filePath !== 'src/App.tsx' && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFile(filePath);
                    }}
                    className={`opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-red-400 transition-opacity ${
                      isSelected ? 'text-slate-200' : 'text-slate-400'
                    }`}
                    title={`Delete ${filePath}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Monaco Editor Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-10 px-3 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3 bg-white dark:bg-[#081026] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-mono font-medium text-slate-800 dark:text-slate-200 truncate">
              {activeFile?.path ?? 'No file selected'}
            </span>
            {readOnly && (
              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap">
                · Read-only
              </span>
            )}
            {isDirty && !readOnly && (
              <span className="text-[11px] font-medium text-orange-600 dark:text-orange-400 whitespace-nowrap">
                · Unsaved edits
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setHistoryOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span>History ({versions.length})</span>
            </button>
            {!readOnly && (
              <button
                onClick={handleSave}
                disabled={!activeFile || !isDirty}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0">
          {activeFile ? (
            <Editor
              height="100%"
              path={activeFile.path}
              language={getMonacoLanguage(activeFile.path)}
              theme={theme === 'dark' ? 'vs-dark' : 'light'}
              value={draftContent}
              onChange={(val) => {
                if (readOnly) return;
                const next = val ?? '';
                setDraftContent(next);
                setIsDirty(next !== activeFile.content);
              }}
              onMount={(editor, monaco) => {
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                  if (readOnly) return;
                  const current = editor.getValue();
                  onSaveFile(activeFile.path, current, true);
                  setIsDirty(false);
                });
              }}
              options={{
                fontSize: editorFontSize,
                fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                minimap: { enabled: false },
                wordWrap: editorWordWrap ? 'on' : 'off',
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 2,
                padding: { top: 12 },
                readOnly,
              }}
            />
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              Select or create a file to edit.
            </div>
          )}
        </div>
      </div>

      {/* Version History Slide-Over */}
      {historyOpen && (
        <div className="absolute right-0 top-10 bottom-0 w-72 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B152E] shadow-xl z-20 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Version History
            </span>
            <button
              onClick={() => setHistoryOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {versions.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No saved snapshots yet.</p>
            ) : (
              versions.map((ver) => (
                <div
                  key={ver.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060D1E] space-y-2"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {ver.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {ver.source.toUpperCase()} · {Object.keys(ver.files).length} files ·{' '}
                    {new Date(ver.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                  {!readOnly && (
                    <button
                      onClick={() => {
                        onRestoreVersion(ver.id);
                        setHistoryOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restore Snapshot
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
