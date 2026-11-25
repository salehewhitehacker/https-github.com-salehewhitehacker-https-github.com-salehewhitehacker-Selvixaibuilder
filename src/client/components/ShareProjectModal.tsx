import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Globe,
  Link2,
  Lock,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CollaboratorRole,
  LinkAccessPermission,
  Project,
  ProjectCollaborator,
  ProjectVisibility,
  UserProfile,
} from '../../shared/types/models.ts';

interface ShareProjectModalProps {
  open: boolean;
  project: Project;
  ownerProfile: UserProfile;
  onUpdateSharing: (
    projectId: string,
    updates: {
      visibility?: ProjectVisibility;
      linkAccess?: LinkAccessPermission;
      collaborators?: ProjectCollaborator[];
    }
  ) => void;
  onOpenPublishModal: () => void;
  onClose: () => void;
}

const ROLE_OPTIONS: Array<{ value: CollaboratorRole; label: string; hint: string }> = [
  { value: 'editor', label: 'Can edit', hint: 'Edit code, AI prompts, and preview' },
  { value: 'admin', label: 'Admin', hint: 'Manage team roles, settings, and publish' },
  { value: 'owner', label: 'Owner', hint: 'Full project ownership and transfer control' },
  { value: 'viewer', label: 'Can view', hint: 'Read-only preview and code inspection' },
];

export const ShareProjectModal: React.FC<ShareProjectModalProps> = ({
  open,
  project,
  ownerProfile,
  onUpdateSharing,
  onOpenPublishModal,
  onClose,
}) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<CollaboratorRole>('editor');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!open) return null;

  const collaborators = project.collaborators ?? [];
  const visibility: ProjectVisibility = project.visibility ?? 'private';
  const linkAccess: LinkAccessPermission = project.linkAccess ?? 'view';
  const subdomainUrl = `https://${project.subdomainSlug || 'selvix-app'}.selvix.app`;

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const email = inviteEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      setInviteError('Enter a valid collaborator email address.');
      return;
    }
    if (email === ownerProfile.email.toLowerCase()) {
      setInviteError('You are already the workspace owner on this project.');
      return;
    }
    if (collaborators.some((c) => c.email.toLowerCase() === email)) {
      setInviteError('This collaborator already has access. Update their role below.');
      return;
    }

    const derivedName =
      inviteName.trim() ||
      email
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());

    const nextMember: ProjectCollaborator = {
      id: `collab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: derivedName,
      email,
      role: inviteRole,
      addedAt: new Date().toISOString(),
    };

    onUpdateSharing(project.id, {
      collaborators: [...collaborators, nextMember],
    });
    setInviteEmail('');
    setInviteName('');
    setInviteError(null);
  };

  const handleChangeMemberRole = (memberId: string, nextRole: CollaboratorRole) => {
    onUpdateSharing(project.id, {
      collaborators: collaborators.map((m) =>
        m.id === memberId ? { ...m, role: nextRole } : m
      ),
    });
  };

  const handleRemoveMember = (memberId: string) => {
    onUpdateSharing(project.id, {
      collaborators: collaborators.filter((m) => m.id !== memberId),
    });
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(subdomainUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-[#05070D] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-project-title"
    >
      {/* Full-Width Top Header */}
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Builder</span>
          </button>
          <div className="min-w-0">
            <h2
              id="share-project-title"
              className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
            >
              Share &amp; Team Permissions — {project.name}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#2589FF]"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Copied Link</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Project Link</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Close share view"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Full-Width Spacious Content Area */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                Collaborators &amp; Access Control
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Invite team members and grant Owner, Admin, Can edit, or Can view permissions for this application.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPublishModal();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap self-start"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Customize .selvix.app Subdomain</span>
            </button>
          </div>

          <div className="grid lg:grid-cols-[1.4fr_1fr] gap-6 items-start">
            {/* Left Column: Invite + People List */}
            <div className="space-y-6">
              <form
                onSubmit={handleInvite}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4"
              >
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Invite Collaborator
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => {
                        setInviteEmail(e.target.value);
                        setInviteError(null);
                      }}
                      placeholder="teammate@company.com"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Display Name (optional)
                    </label>
                    <input
                      type="text"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="e.g. Amina Bello"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Permission:
                    </label>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as CollaboratorRole)}
                      className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
                      aria-label="Collaborator permission"
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} — {opt.hint}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Add Member</span>
                  </button>
                </div>

                {inviteError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{inviteError}</p>
                )}
              </form>

              {/* People with Access Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    People with access ({collaborators.length + 1})
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Manage roles anytime
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-white/10">
                  <div className="px-6 py-3.5 bg-slate-50/70 dark:bg-[#070C18] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#0B1F4A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {ownerProfile.fullName
                          .split(' ')
                          .map((w) => w[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {ownerProfile.fullName} (You)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {ownerProfile.email}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] shrink-0">
                      Owner
                    </span>
                  </div>

                  {collaborators.length === 0 ? (
                    <div className="px-6 py-8 text-xs text-slate-500 dark:text-slate-400 text-center">
                      No collaborators added yet. Use the form above to invite someone with Can edit, Admin, Owner, or Can view access.
                    </div>
                  ) : (
                    collaborators.map((member) => (
                      <div
                        key={member.id}
                        className="px-6 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center shrink-0">
                            {member.name
                              .split(' ')
                              .map((w) => w[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {member.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {member.email}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={member.role}
                            onChange={(e) =>
                              handleChangeMemberRole(member.id, e.target.value as CollaboratorRole)
                            }
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            aria-label={`Role for ${member.name}`}
                          >
                            {ROLE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(member.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                            title="Remove access"
                            aria-label={`Remove ${member.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Link Access, Visibility & Role Guide */}
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Visibility &amp; Share Link
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                    {visibility === 'private' ? (
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                    ) : visibility === 'workspace' ? (
                      <Users className="w-3.5 h-3.5 text-[#0B57D0]" />
                    ) : (
                      <Globe className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    <span>Project Visibility</span>
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) =>
                      onUpdateSharing(project.id, {
                        visibility: e.target.value as ProjectVisibility,
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                  >
                    <option value="private">Private — Only invited members</option>
                    <option value="workspace">Workspace — Anyone in {ownerProfile.workspaceName}</option>
                    <option value="public">Public — Anyone with the link</option>
                  </select>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-white/10">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                    <Link2 className="w-3.5 h-3.5 text-orange-500" />
                    <span>Anyone with link permission</span>
                  </label>
                  <select
                    value={linkAccess}
                    onChange={(e) =>
                      onUpdateSharing(project.id, {
                        linkAccess: e.target.value as LinkAccessPermission,
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                  >
                    <option value="none">Restricted — Invited people only</option>
                    <option value="view">Can view — Preview &amp; inspect code</option>
                    <option value="edit">Can edit — Collaborate &amp; run AI prompts</option>
                  </select>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070C18] p-3.5 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Selvix Project Subdomain
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {subdomainUrl}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline shrink-0"
                    >
                      {copiedLink ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Shield className="w-4 h-4 text-emerald-500" />
                  <span>Permission Levels &amp; MVP Status</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {ROLE_OPTIONS.map((r) => (
                    <li key={r.value}>
                      <strong className="text-slate-900 dark:text-white">{r.label}:</strong> {r.hint}
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-white/10 leading-relaxed">
                  Permissions are persisted locally in your workspace. Real-time multi-user sync and email invites activate when cloud auth is connected.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
