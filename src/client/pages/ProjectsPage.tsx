import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Layers,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import type { PlatformTemplateSummary, Project } from '../../shared/types/models.ts';
import { resolveProjectPreviewImage } from '../../shared/templates/projectPreviewResolver.ts';
import type { ProjectListFilter } from '../components/Sidebar.tsx';
import { fetchWatermarkEntitlements } from '../services/platformApi.ts';
import { exportProjectAsZip } from '../services/zipExporter.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { RenameModal } from '../components/RenameModal.tsx';

interface ProjectsPageProps {
  projects: Project[];
  templatesCatalog?: PlatformTemplateSummary[] | null;
  initialFilter?: ProjectListFilter;
  onOpenProject: (projectId: string) => void;
  onNewProject: () => void;
  onRenameProject: (projectId: string, name: string) => void;
  onToggleStar: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenMobileMenu: () => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  templatesCatalog,
  initialFilter = 'all',
  onOpenProject,
  onNewProject,
  onRenameProject,
  onToggleStar,
  onDeleteProject,
  onOpenMobileMenu,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ProjectListFilter>(initialFilter);
  const [renameTarget, setRenameTarget] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  React.useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const filtered = useMemo(() => {
    return [...projects]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .filter((p) => {
        const okStar = filter !== 'starred' || p.starred;
        const okSearch =
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.description.toLowerCase().includes(search.toLowerCase());
        return okStar && okSearch;
      });
  }, [projects, search, filter]);

  return (
    <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#05070D]">
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
          >
            <Menu className="w-4 h-4" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            {filter === 'starred'
              ? 'Starred Projects'
              : filter === 'recent'
              ? 'Recent Projects'
              : 'All Projects'}
          </h1>
        </div>
        <button
          onClick={onNewProject}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </button>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-[#0D1322] p-1 rounded-lg border border-slate-200 dark:border-white/10">
            {(
              [
                { id: 'all', label: `All (${projects.length})` },
                { id: 'recent', label: 'Recent' },
                { id: 'starred', label: `Starred (${projects.filter((p) => p.starred).length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'bg-white dark:bg-[#0B57D0] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No matching projects found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create a new project or adjust your search filter.
            </p>
            <button
              onClick={onNewProject}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Project
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((proj) => {
              const lastMsg = proj.messages[proj.messages.length - 1];
              const previewImg = resolveProjectPreviewImage(proj, templatesCatalog);
              return (
                <div
                  key={proj.id}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden flex flex-col justify-between hover:border-[#2589FF]/60 transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="relative w-full aspect-video bg-gradient-to-br from-slate-100 via-blue-50 to-orange-50 dark:from-[#0B1426] dark:via-[#111F3D] dark:to-[#1B1418] border-b border-slate-200 dark:border-white/10 overflow-hidden text-left"
                  >
                    {previewImg ? (
                      <img
                        src={previewImg}
                        alt={`${proj.name} preview`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#0B57D0] dark:text-[#60A5FA]">
                            <Layers className="w-3 h-3" />
                            React Workspace
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {Object.keys(proj.files).length} files
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">
                            {proj.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {lastMsg ? lastMsg.content : proj.description}
                          </div>
                        </div>
                      </div>
                    )}
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-medium backdrop-blur-sm">
                      <MessageSquare className="w-2.5 h-2.5 text-orange-400" />
                      {proj.messages.length} msgs
                    </span>
                  </button>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <button
                            onClick={() => onOpenProject(proj.id)}
                            className="text-left text-base font-bold text-slate-900 dark:text-white hover:text-[#2589FF] transition-colors line-clamp-1"
                          >
                            {proj.name}
                          </button>
                          {proj.isShared && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-[#0B57D0]/15 text-[#0B57D0] dark:text-[#60A5FA] text-[10px] font-semibold">
                              <Users className="w-2.5 h-2.5" />
                              <span>
                                Shared by {proj.sharedByName || proj.sharedByEmail || 'Team'} ·{' '}
                                {proj.sharedRole === 'viewer'
                                  ? 'Can view'
                                  : proj.sharedRole === 'admin'
                                  ? 'Admin'
                                  : proj.sharedRole === 'owner'
                                  ? 'Owner'
                                  : 'Can edit'}
                              </span>
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => onToggleStar(proj.id)}
                          className="p-1 text-slate-400 hover:text-orange-500 shrink-0"
                          title="Star project"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              proj.starred ? 'text-orange-500 fill-orange-500' : ''
                            }`}
                          />
                        </button>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {lastMsg ? lastMsg.content : proj.description}
                      </p>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums pt-0.5">
                        {Object.keys(proj.files).length} files · {proj.versions.length} versions ·{' '}
                        {new Date(proj.updatedAt).toLocaleDateString()}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
                      <button
                        onClick={() => onOpenProject(proj.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Continue Chat</span>
                      </button>

                      <div className="flex items-center gap-1">
                        {(!proj.isShared || proj.sharedRole === 'owner' || proj.sharedRole === 'admin') && (
                          <button
                            onClick={() => setRenameTarget(proj)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                            title="Rename"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            let showWm = true;
                            try {
                              const ent = await fetchWatermarkEntitlements(proj.userId, proj.id);
                              showWm = ent.showWatermark;
                            } catch {}
                            await exportProjectAsZip(proj, showWm);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                          title="Export ZIP"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {!proj.isShared && (
                          <button
                            onClick={() => setDeleteTarget(proj)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <RenameModal
        open={Boolean(renameTarget)}
        initialName={renameTarget?.name ?? ''}
        onSave={(nextName) => {
          if (renameTarget) onRenameProject(renameTarget.id, nextName);
        }}
        onClose={() => setRenameTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Project"
        description={`Delete "${deleteTarget?.name ?? ''}"? All files and chat history stored locally for this project will be removed.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteTarget) onDeleteProject(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
