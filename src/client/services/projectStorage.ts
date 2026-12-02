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
 * Modular Storage Adapter Interface.
 */
export interface ProjectStorageAdapter {
  getProjects(): Project[];
  saveProjects(projects: Project[]): void;
  getUsageRecords(): AIUsageRecord[];
  saveUsageRecords(records: AIUsageRecord[]): void;
  getUserProfile(): UserProfile;
  saveUserProfile(profile: UserProfile): void;
  getSettings(): WorkspaceSettings;
  saveSettings(settings: WorkspaceSettings): void;
  getActiveProjectId(): string | null;
  saveActiveProjectId(projectId: string | null): void;
}

const KEYS = {
  projects: 'selvix_mvp_projects_v1',
  usage: 'selvix_mvp_usage_v1',
  profile: 'selvix_mvp_profile_v1',
  settings: 'selvix_mvp_settings_v1',
  activeProject: 'selvix_mvp_active_project_v1',
  seeded: 'selvix_mvp_seeded_v1',
};

const REMOVED_DEMO_PROJECT_ID = 'proj-demo-paybridge';

const DEFAULT_PROFILE: UserProfile = {
  id: 'user-selvix-local',
  fullName: 'Selvix Builder',
  email: 'selvixtechnology@gmail.com',
  workspaceName: 'Selvix Studio',
  role: 'Founder & Product Architect',
  region: 'Africa · Global',
  planTier: 'Free',
  monthlyCreditsLimit: 30,
  topUpCredits: 0,
  billingCycle: 'monthly',
  createdAt: new Date().toISOString(),
};

const DEFAULT_SETTINGS: WorkspaceSettings = {
  autoRefreshPreview: true,
  defaultPreviewDevice: 'desktop',
  editorFontSize: 13,
  editorWordWrap: true,
};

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

export const localProjectStorage: ProjectStorageAdapter = {
  getProjects(): Project[] {
    const stored = safeReadJson<Project[]>(KEYS.projects, []);
    const cleaned = stored.filter((p) => p.id !== REMOVED_DEMO_PROJECT_ID);
    if (cleaned.length !== stored.length) {
      safeWriteJson(KEYS.projects, cleaned);
      try {
        if (localStorage.getItem(KEYS.activeProject) === REMOVED_DEMO_PROJECT_ID) {
          localStorage.removeItem(KEYS.activeProject);
        }
      } catch {
        // ignore
      }
    }
    return cleaned;
  },

  saveProjects(projects: Project[]): void {
    try {
      localStorage.setItem(KEYS.seeded, '1');
    } catch {
      // ignore
    }
    safeWriteJson(
      KEYS.projects,
      projects.filter((p) => p.id !== REMOVED_DEMO_PROJECT_ID)
    );
  },

  getUsageRecords(): AIUsageRecord[] {
    return safeReadJson<AIUsageRecord[]>(KEYS.usage, []);
  },

  saveUsageRecords(records: AIUsageRecord[]): void {
    safeWriteJson(KEYS.usage, records);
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

  getActiveProjectId(): string | null {
    try {
      const id = localStorage.getItem(KEYS.activeProject);
      return id === REMOVED_DEMO_PROJECT_ID ? null : id;
    } catch {
      return null;
    }
  },

  saveActiveProjectId(projectId: string | null): void {
    try {
      if (projectId && projectId !== REMOVED_DEMO_PROJECT_ID) {
        localStorage.setItem(KEYS.activeProject, projectId);
      } else {
        localStorage.removeItem(KEYS.activeProject);
      }
    } catch {
      // ignore
    }
  },
};
