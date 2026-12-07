import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Link2,
  Loader2,
  Lock,
  Mail,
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
import {
  createProjectInvitationApi,
  fetchProjectInvitationsApi,
  revokeProjectInvitationApi,
  updateProjectInvitationRoleApi,
} from '../services/platformApi.ts';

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
  const [inviteSuccess, setInviteSuccess] = useState<{
    message: string;
    verifyUrl?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedVerifyId, setCopiedVerifyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetchProjectInvitationsApi(project.id)
      .then((serverInvites) => {
        if (cancelled || serverInvites.length === 0) return;
        const mapped: ProjectCollaborator[] = serverInvites.map((inv) => ({
          id: inv.id,
          name: inv.inviteeName || inv.inviteeEmail.split('@')[0],
          email: inv.inviteeEmail,
          role: inv.role,
          status: inv.status,
          verifiedAt: inv.verifiedAt ?? null,
          addedAt: inv.createdAt,
        }));
        onUpdateSharing(project.id, { collaborators: mapped });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project.id]);

  if (!open) return null;

  const collaborators = project.collaborators ?? [];
  const visibility: ProjectVisibility = project.visibility ?? 'private';
  const linkAccess: LinkAccessPermission = project.linkAccess ?? 'view';
  const subdomainUrl = `https://${project.subdomainSlug || 'selvix-app'}.selvix.app`;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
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

    setSubmitting(true);
    setInviteError(null);
    setInviteSuccess(null);

    try {
      const res = await createProjectInvitationApi({
        projectId: project.id,
        projectName: project.name,
        projectDescription: project.description,
        subdomainSlug: project.subdomainSlug,
        visibility,
        linkAccess,
        ownerName: ownerProfile.fullName,
        ownerEmail: ownerProfile.email,
        files: project.files,
        inviteeEmail: email,
        inviteeName: derivedName,
        role: inviteRole,
      });

      const nextMember: ProjectCollaborator = {
        id: res.invitation.id,
        name: res.invitation.inviteeName || derivedName,
        email: res.invitation.inviteeEmail,
        role: res.invitation.role,
        status: res.invitation.status,
        verifyUrl: res.verifyUrl,
        verifiedAt: res.invitation.verifiedAt ?? null,
        addedAt: res.invitation.createdAt,
      };

      onUpdateSharing(project.id, {
        collaborators: [...collaborators, nextMember],
      });

      setInviteEmail('');
      setInviteName('');
      setInviteSuccess({
        message: res.emailSent
          ? `Mwaliko wenye kiungo cha uthibitisho umetumwa kwenda ${email}. Akithibitisha, mradi utaonekana kwenye akaunti yake.`
          : res.emailConfigured
          ? `Mwaliko umehifadhiwa, lakini barua pepe ilishindwa kutumwa (${res.emailError || 'SMTP error'}). Nakili kiungo cha uthibitisho hapo chini umtumie moja kwa moja.`
          : `Mwaliko umehifadhiwa na kiungo cha uthibitisho kimeundwa! Weka cPanel SMTP kwenye .env ili barua pepe zitumwe kiotomatiki, au nakili kiungo hiki umtumie:`,
        verifyUrl: res.verifyUrl,
      });
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Failed to invite collaborator.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeMemberRole = async (memberId: string, nextRole: CollaboratorRole) => {
    onUpdateSharing(project.id, {
      collaborators: collaborators.map((m) =>
        m.id === memberId ? { ...m, role: nextRole } : m
      ),
    });
    updateProjectInvitationRoleApi(project.id, memberId, nextRole).catch(() => {});
  };

  const handleRemoveMember = async (memberId: string) => {
    onUpdateSharing(project.id, {
      collaborators: collaborators.filter((m) => m.id !== memberId),
    });
    revokeProjectInvitationApi(project.id, memberId).catch(() => {});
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

  const handleCopyVerifyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedVerifyId(id);
      setTimeout(() => setCopiedVerifyId(null), 1800);
    } catch {
      setCopiedVerifyId(null);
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
                Invite team members by email. They receive a verification link, and once verified the project appears directly in their Selvix account.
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
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Invite Collaborator
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#0B57D0] dark:text-[#60A5FA] font-medium">
                    <Mail className="w-3 h-3" />
                    <span>Email verification link</span>
                  </span>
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
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>{submitting ? 'Sending Invite...' : 'Add & Send Invite'}</span>
                  </button>
                </div>

                {inviteError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{inviteError}</p>
                )}

                {inviteSuccess && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 space-y-2 text-xs text-emerald-800 dark:text-emerald-200">
                    <p>{inviteSuccess.message}</p>
                    {inviteSuccess.verifyUrl && (
                      <div className="flex items-center justify-between gap-2 bg-white/80 dark:bg-[#070C18] border border-emerald-200 dark:border-white/10 rounded-lg px-2.5 py-1.5">
                        <span className="font-mono text-[11px] truncate text-slate-700 dark:text-slate-300">
                          {inviteSuccess.verifyUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyVerifyUrl('latest', inviteSuccess.verifyUrl!)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0B57D0] text-white text-[11px] font-semibold shrink-0"
                        >
                          {copiedVerifyId === 'latest' ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Verify Link</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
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
                      No collaborators added yet. Use the form above to send an email verification invite with Can edit, Admin, Owner, or Can view access.
                    </div>
                  ) : (
                    collaborators.map((member) => (
                      <div
                        key={member.id}
                        className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3"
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
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {member.name}
                              </span>
                              {member.status === 'verified' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-semibold">
                                  <Clock className="w-2.5 h-2.5" />
                                  Pending verify
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {member.email}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {member.verifyUrl && member.status !== 'verified' && (
                            <button
                              type="button"
                              onClick={() => handleCopyVerifyUrl(member.id, member.verifyUrl!)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#2589FF]"
                            >
                              {copiedVerifyId === member.id ? 'Copied!' : 'Copy Link'}
                            </button>
                          )}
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
                  <span>Permission Levels &amp; Verification</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {ROLE_OPTIONS.map((r) => (
                    <li key={r.value}>
                      <strong className="text-slate-900 dark:text-white">{r.label}:</strong> {r.hint}
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-white/10 leading-relaxed">
                  Invited members verify access via their email link, and the shared project appears inside their account automatically.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
