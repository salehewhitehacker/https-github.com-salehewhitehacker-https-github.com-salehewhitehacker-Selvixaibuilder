import React, { useEffect, useMemo, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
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

interface FileTreeNode {
  name: string;
  path: string;
  type: 'folder' | 'file';
  children: FileTreeNode[];
}

function buildFileTree(paths: string[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];

  for (const rawPath of paths) {
    const parts = rawPath.split('/').filter(Boolean);
    let currentLevel = root;
    let accum = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      accum = accum ? `${accum}/${part}` : part;
      const isFile = i === parts.length - 1;

      let existing = currentLevel.find(
        (node) => node.name === part && node.type === (isFile ? 'file' : 'folder')
      );
      if (!existing) {
        existing = {
          name: part,
          path: accum,
          type: isFile ? 'file' : 'folder',
          children: [],
        };
        currentLevel.push(existing);
      }
      currentLevel = existing.children;
    }
  }

  const sortNodes = (nodes: FileTreeNode[]): FileTreeNode[] => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      if (a.name === 'App.tsx') return -1;
      if (b.name === 'App.tsx') return 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) {
      if (node.type === 'folder') {
        sortNodes(node.children);
      }
    }
    return nodes;
  };

  return sortNodes(root);
}

function getMonacoLanguage(rawPath: string): string {
  const path = rawPath.toLowerCase();
  const base = path.split('/').pop() || path;
  if (base === 'dockerfile' || base.endsWith('.dockerfile')) return 'dockerfile';
  if (path.endsWith('.tsx') || path.endsWith('.ts')) return 'typescript';
  if (path.endsWith('.jsx') || path.endsWith('.js') || path.endsWith('.mjs') || path.endsWith('.cjs')) {
    return 'javascript';
  }
  if (path.endsWith('.css') || path.endsWith('.scss')) return 'css';
  if (path.endsWith('.html') || path.endsWith('.htm') || path.endsWith('.vue') || path.endsWith('.svelte')) {
    return 'html';
  }
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.md') || path.endsWith('.mdx')) return 'markdown';
  if (path.endsWith('.py')) return 'python';
  if (path.endsWith('.php')) return 'php';
  if (path.endsWith('.java')) return 'java';
  if (path.endsWith('.cs')) return 'csharp';
  if (path.endsWith('.go')) return 'go';
  if (path.endsWith('.rs')) return 'rust';
  if (path.endsWith('.dart')) return 'dart';
  if (path.endsWith('.kt') || path.endsWith('.kts')) return 'kotlin';
  if (path.endsWith('.swift')) return 'swift';
  if (path.endsWith('.sql')) return 'sql';
  if (path.endsWith('.c') || path.endsWith('.h')) return 'c';
  if (
    path.endsWith('.cpp') ||
    path.endsWith('.cc') ||
    path.endsWith('.cxx') ||
    path.endsWith('.hpp')
  ) {
    return 'cpp';
  }
  if (path.endsWith('.yml') || path.endsWith('.yaml')) return 'yaml';
  if (path.endsWith('.xml') || path.endsWith('.csproj') || path.endsWith('.plist')) return 'xml';
  if (path.endsWith('.sh') || path.endsWith('.bash')) return 'shell';
  if (path.endsWith('.toml') || path.endsWith('.ini') || path.endsWith('.env') || path.endsWith('.env.example')) {
    return 'ini';
  }
  return 'plaintext';
}

function getFileBadge(rawName: string): { label: string; colorClass: string } {
  const name = rawName.toLowerCase();
  if (name.endsWith('.tsx')) return { label: 'TSX', colorClass: 'text-[#3B82F6]' };
  if (name.endsWith('.ts')) return { label: 'TS', colorClass: 'text-[#0EA5E9]' };
  if (name.endsWith('.jsx')) return { label: 'JSX', colorClass: 'text-[#60A5FA]' };
  if (name.endsWith('.js') || name.endsWith('.mjs')) return { label: 'JS', colorClass: 'text-amber-500' };
  if (name.endsWith('.css') || name.endsWith('.scss')) return { label: 'CSS', colorClass: 'text-cyan-500' };
  if (name.endsWith('.html') || name.endsWith('.htm')) return { label: 'HTML', colorClass: 'text-orange-500' };
  if (name.endsWith('.json')) return { label: 'JSON', colorClass: 'text-emerald-500' };
  if (name.endsWith('.md')) return { label: 'MD', colorClass: 'text-slate-400' };
  if (name.endsWith('.py')) return { label: 'PY', colorClass: 'text-yellow-500' };
  if (name.endsWith('.php')) return { label: 'PHP', colorClass: 'text-indigo-400' };
  if (name.endsWith('.java')) return { label: 'JAVA', colorClass: 'text-red-500' };
  if (name.endsWith('.cs')) return { label: 'C#', colorClass: 'text-purple-500' };
  if (name.endsWith('.go')) return { label: 'GO', colorClass: 'text-sky-400' };
  if (name.endsWith('.rs')) return { label: 'RS', colorClass: 'text-orange-600' };
  if (name.endsWith('.dart')) return { label: 'DART', colorClass: 'text-teal-500' };
  if (name.endsWith('.kt') || name.endsWith('.kts')) return { label: 'KT', colorClass: 'text-violet-500' };
  if (name.endsWith('.swift')) return { label: 'SWIFT', colorClass: 'text-orange-500' };
  if (name.endsWith('.sql')) return { label: 'SQL', colorClass: 'text-emerald-400' };
  if (name.endsWith('.c') || name.endsWith('.h')) return { label: 'C', colorClass: 'text-blue-500' };
  if (name.endsWith('.cpp') || name.endsWith('.cc') || name.endsWith('.hpp')) {
    return { label: 'C++', colorClass: 'text-blue-600' };
  }
  if (name.endsWith('.vue')) return { label: 'VUE', colorClass: 'text-emerald-500' };
  if (name.endsWith('.svelte')) return { label: 'SVELTE', colorClass: 'text-orange-500' };
  if (name.endsWith('.yml') || name.endsWith('.yaml') || name.endsWith('.toml')) {
    return { label: 'CFG', colorClass: 'text-slate-400' };
  }
  return { label: 'FILE', colorClass: 'text-slate-400' };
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
  const filePaths = useMemo(
    () => Object.keys(files).sort((a, b) => a.localeCompare(b)),
    [files]
  );
  const fileTree = useMemo(() => buildFileTree(filePaths), [filePaths]);
  const activeFile = files[activeFilePath] ?? (filePaths[0] ? files[filePaths[0]] : undefined);

  const [draftContent, setDraftContent] = useState(activeFile?.content ?? '');
  const [isDirty, setIsDirty] = useState(false);
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('src/components/');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setDraftContent(activeFile?.content ?? '');
    setIsDirty(false);
  }, [activeFile?.path, activeFile?.content]);

  const toggleFolder = (folderPath: string) => {
    setCollapsedFolders((prev) => ({
      ...prev,
      [folderPath]: !prev[folderPath],
    }));
  };

  const handleSave = () => {
    if (!activeFile) return;
    onSaveFile(activeFile.path, draftContent, true);
    setIsDirty(false);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFilePath.trim().replace(/^\/+/, '');
    if (!cleaned || cleaned.endsWith('/') || files[cleaned]) return;
    onCreateFile(cleaned);
    onSelectFile(cleaned);
    setCreatingFile(false);
    setNewFilePath('src/components/');
  };

  const renderTreeNodes = (nodes: FileTreeNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      if (node.type === 'folder') {
        const isCollapsed = Boolean(collapsedFolders[node.path]);
        return (
          <div key={`folder-${node.path}`}>
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              style={{ paddingLeft: `${depth * 12 + 8}px` }}
              className="w-full flex items-center gap-1.5 pr-2 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors text-left"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              {isCollapsed ? (
                <Folder className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
              ) : (
                <FolderOpen className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
            {!isCollapsed && (
              <div className="space-y-0.5">{renderTreeNodes(node.children, depth + 1)}</div>
            )}
          </div>
        );
      }

      const isSelected = activeFile?.path === node.path;
      const badge = getFileBadge(node.name);
      return (
        <div
          key={`file-${node.path}`}
          style={{ paddingLeft: `${depth * 12 + 12}px` }}
          className={`group flex items-center justify-between gap-1 pr-2 py-1.5 rounded-md text-xs cursor-pointer transition-colors ${
            isSelected
              ? 'bg-[#0B1F4A] text-white font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
          }`}
          onClick={() => onSelectFile(node.path)}
          title={node.path}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <FileCode2
              className={`w-3.5 h-3.5 shrink-0 ${
                isSelected ? 'text-orange-400' : badge.colorClass
              }`}
            />
            <span className="truncate font-mono text-[11.5px]">{node.name}</span>
          </span>
          {!readOnly && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteFile(node.path);
              }}
              className={`opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-red-400 transition-opacity shrink-0 ${
                isSelected ? 'text-slate-200' : 'text-slate-400'
              }`}
              title={`Delete ${node.path}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      );
    });
  };

  const breadcrumbs = activeFile ? activeFile.path.split('/').filter(Boolean) : [];

  return (
    <div className="flex h-full bg-white dark:bg-[#070E21] relative overflow-hidden">
      {/* Hierarchical File Explorer (AI Studio & Lovable style) */}
      <div className="w-56 sm:w-60 border-r border-slate-200 dark:border-slate-800/80 flex flex-col shrink-0 bg-slate-50/75 dark:bg-[#060D1E]">
        <div className="h-10 px-3 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Files
            </span>
            {filePaths.length > 0 && (
              <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                ({filePaths.length})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {!readOnly && (
              <button
                type="button"
                onClick={() => setCreatingFile((v) => !v)}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title="New file"
                aria-label="New file"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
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

        <div className="flex-1 overflow-y-auto py-2 px-1.5 space-y-0.5">
          {filePaths.length === 0 ? (
            <div className="px-3 py-8 text-center space-y-2">
              <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                No files generated yet
              </p>
              <p className="text-[10px] text-slate-400 dark:text-slate-600 leading-relaxed">
                Generated folders and components appear here once you send a prompt.
              </p>
            </div>
          ) : (
            renderTreeNodes(fileTree)
          )}
        </div>
      </div>

      {/* Monaco Editor Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-10 px-3 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3 bg-white dark:bg-[#081026] shrink-0">
          <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
            {breadcrumbs.length > 0 ? (
              <div className="flex items-center gap-1 text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                {breadcrumbs.map((segment, idx) => {
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <React.Fragment key={`${segment}-${idx}`}>
                      {idx > 0 && <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />}
                      <span
                        className={
                          isLast
                            ? 'font-semibold text-slate-900 dark:text-slate-100 truncate'
                            : 'truncate'
                        }
                      >
                        {segment}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                Code workspace
              </span>
            )}
            {readOnly && activeFile && (
              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap ml-1">
                · Read-only
              </span>
            )}
            {isDirty && !readOnly && (
              <span className="text-[11px] font-medium text-orange-600 dark:text-orange-400 whitespace-nowrap ml-1">
                · Unsaved
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span>History ({versions.length})</span>
            </button>
            {!readOnly && activeFile && (
              <button
                type="button"
                onClick={handleSave}
                disabled={!isDirty}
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
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-[#FAF9F6] dark:bg-[#05070D] select-none">
              <div className="max-w-sm space-y-3">
                <div className="w-11 h-11 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] flex items-center justify-center mx-auto text-slate-400">
                  <Code2 className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No source files yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Send a prompt in the chat and Selvix AI will organize your React components, styles, and data modules into clean folders here.
                </p>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewFilePath('src/App.tsx');
                      setCreatingFile(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] transition-colors"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-[#0B57D0]" />
                    <span>Create file manually</span>
                  </button>
                )}
              </div>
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
