import type {
  AIUsageRecord,
  Project,
  UserProfile,
} from '../../shared/types/models.ts';

export interface WorkspaceSettings {
  autoRefreshPreview: boolean;
  defaultPreviewDevice: 'desktop' | 'mobile';
  editorFontSize: number;
  editorWordWrap: boolean;
}

/**
 * Modular Storage Adapter Interface (scoped per authenticated user UID).
 */
export interface ProjectStorageAdapter {
  getProjects(uid?: string): Project[];
  saveProjects(projects: Project[], uid?: string): void;
  getUsageRecords(uid?: string): AIUsageRecord[];
  saveUsageRecords(records: AIUsageRecord[], uid?: string): void;
  getUserProfile(): UserProfile;
  saveUserProfile(profile: UserProfile): void;
  getSettings(): WorkspaceSettings;
  saveSettings(settings: WorkspaceSettings): void;
  getActiveProjectId(uid?: string): string | null;
  saveActiveProjectId(projectId: string | null, uid?: string): void;
}

const KEYS = {
  projectsBase: 'selvix_mvp_projects_v2',
  usageBase: 'selvix_mvp_usage_v2',
  activeProjectBase: 'selvix_mvp_active_project_v2',
  profile: 'selvix_mvp_profile_v1',
  settings: 'selvix_mvp_settings_v1',
};

const REMOVED_DEMO_PROJECT_ID = 'proj-demo-paybridge';

const DEFAULT_PROFILE: UserProfile = {
  id: 'user-selvix-local',
  fullName: 'Selvix Builder',
  email: 'selvixtechnology@gmail.com',
  workspaceName: 'Selvix Builder',
  role: 'Founder & Product Architect',
  region: 'Africa · Global',
  planTier: 'Free',
  monthlyCreditsLimit: 30,
  topUpCredits: 0,
  billingCycle: 'monthly',
  templatesEnabled: false,
  createdAt: new Date().toISOString(),
};

const DEFAULT_SETTINGS: WorkspaceSettings = {
  autoRefreshPreview: true,
  defaultPreviewDevice: 'desktop',
  editorFontSize: 13,
  editorWordWrap: true,
};

function scopedKey(base: string, uid?: string): string {
  const safeUid = (uid || DEFAULT_PROFILE.id).trim().replace(/[^a-zA-Z0-9._-]/g, '_') || DEFAULT_PROFILE.id;
  return `${base}_${safeUid}`;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('[Selvix Storage] Unable to persist to localStorage:', err);
  }
}

function compactProjectsForStorage(
  projects: Project[],
  maxVersionsPerProject: number,
  stripHeavyTelemetry = false
): Project[] {
  return projects.map((proj) => ({
    ...proj,
    messages: (proj.messages ?? []).map((msg) => {
      const base = stripHeavyTelemetry
        ? {
            ...msg,
            executionEvents: undefined,
            executionMetrics: undefined,
          }
        : msg;
      return {
        ...base,
        attachments: msg.attachments?.map((att) => ({
          id: att.id,
          name: att.name,
          category: att.category,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          ...(att.assetUrl ? { assetUrl: att.assetUrl } : {}),
          ...(att.previewUrl &&
          (!att.previewUrl.startsWith('data:') || (!att.assetUrl && att.previewUrl.length <= 24_000))
            ? { previewUrl: att.previewUrl }
            : {}),
          scanStatus: att.scanStatus,
          ...(att.securityNote ? { securityNote: att.securityNote } : {}),
        })),
      };
    }),
    versions:
      maxVersionsPerProject > 0
        ? (proj.versions ?? []).slice(0, maxVersionsPerProject)
        : [],
  }));
}

function dedupeStorageProjects(list: Project[]): Project[] {
  const seen = new Set<string>();
  const out: Project[] = [];
  for (const p of list) {
    if (!p || !p.id || p.id === REMOVED_DEMO_PROJECT_ID || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

export const localProjectStorage: ProjectStorageAdapter = {
  getProjects(uid?: string): Project[] {
    const key = scopedKey(KEYS.projectsBase, uid);
    const activeKey = scopedKey(KEYS.activeProjectBase, uid);
    const stored = safeReadJson<Project[]>(key, []);
    const cleaned = dedupeStorageProjects(stored);
    if (cleaned.length !== stored.length) {
      safeWriteJson(key, cleaned);
      try {
        if (localStorage.getItem(activeKey) === REMOVED_DEMO_PROJECT_ID) {
          localStorage.removeItem(activeKey);
        }
      } catch {
        // ignore
      }
    }
    return cleaned;
  },

  saveProjects(projects: Project[], uid?: string): void {
    const key = scopedKey(KEYS.projectsBase, uid);
    const filtered = dedupeStorageProjects(projects);
    const attempts: Array<{ versions: number; stripTelemetry: boolean }> = [
      { versions: 12, stripTelemetry: false },
      { versions: 5, stripTelemetry: false },
      { versions: 2, stripTelemetry: false },
      { versions: 1, stripTelemetry: true },
      { versions: 0, stripTelemetry: true },
    ];
    for (const attempt of attempts) {
      try {
        localStorage.setItem(
          key,
          JSON.stringify(
            compactProjectsForStorage(filtered, attempt.versions, attempt.stripTelemetry)
          )
        );
        return;
      } catch {
        // Progressively trim snapshots and bulky logs while keeping every chat message & active file intact
      }
    }
    console.warn('[Selvix Storage] Unable to persist projects to localStorage.');
  },

  getUsageRecords(uid?: string): AIUsageRecord[] {
    return safeReadJson<AIUsageRecord[]>(scopedKey(KEYS.usageBase, uid), []);
  },

  saveUsageRecords(records: AIUsageRecord[], uid?: string): void {
    safeWriteJson(scopedKey(KEYS.usageBase, uid), records);
  },

  getUserProfile(): UserProfile {
    return {
      ...DEFAULT_PROFILE,
      ...safeReadJson<Partial<UserProfile>>(KEYS.profile, DEFAULT_PROFILE),
    };
  },

  saveUserProfile(profile: UserProfile): void {
    safeWriteJson(KEYS.profile, profile);
  },

  getSettings(): WorkspaceSettings {
    return {
      ...DEFAULT_SETTINGS,
      ...safeReadJson<Partial<WorkspaceSettings>>(KEYS.settings, DEFAULT_SETTINGS),
    };
  },

  saveSettings(settings: WorkspaceSettings): void {
    safeWriteJson(KEYS.settings, settings);
  },

  getActiveProjectId(uid?: string): string | null {
    try {
      const id = localStorage.getItem(scopedKey(KEYS.activeProjectBase, uid));
      return id === REMOVED_DEMO_PROJECT_ID ? null : id;
    } catch {
      return null;
    }
  },

  saveActiveProjectId(projectId: string | null, uid?: string): void {
    const activeKey = scopedKey(KEYS.activeProjectBase, uid);
    try {
      if (projectId && projectId !== REMOVED_DEMO_PROJECT_ID) {
        localStorage.setItem(activeKey, projectId);
      } else {
        localStorage.removeItem(activeKey);
      }
    } catch {
      // ignore
    }
  },
};
