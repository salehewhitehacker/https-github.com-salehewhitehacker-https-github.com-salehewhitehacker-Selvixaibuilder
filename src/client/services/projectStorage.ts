import { STARTER_TEMPLATES } from '../../shared/templates/starterTemplates.ts';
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
 * MVP uses browser localStorage; swap implementation for Supabase PostgreSQL client
 * without changing UI hooks or components.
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

function createSeedProject(): Project {
  const starter = STARTER_TEMPLATES[4] ?? STARTER_TEMPLATES[0];
  const now = new Date().toISOString();
  return {
    id: 'proj-demo-paybridge',
    userId: DEFAULT_PROFILE.id,
    name: 'PayBridge Treasury Demo',
    description: starter.description,
    templateId: starter.id,
    previewImage: starter.previewImage,
    subdomainSlug: 'paybridge-treasury',
    visibility: 'private',
    linkAccess: 'view',
    collaborators: [],
    files: structuredClone(starter.files),
    messages: [
      {
        id: 'msg-welcome-1',
        role: 'assistant',
        content:
          'Loaded the PayBridge Treasury starter workspace. Ask me to add charts, new currency corridors, invoice exports, or edit any file directly in the Monaco editor.',
        plan: [
          'Multi-currency switcher (USD, NGN, KES)',
          'Live transaction filtering and search',
          'Responsive tabular ledger view',
        ],
        createdAt: now,
      },
    ],
    versions: [
      {
        id: 'ver-initial-seed',
        label: 'Starter template snapshot',
        source: 'template',
        createdAt: now,
        files: structuredClone(starter.files),
      },
    ],
    starred: true,
    lastPrompt: 'Starter SaaS Dashboard template',
    createdAt: now,
    updatedAt: now,
  };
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

export const localProjectStorage: ProjectStorageAdapter = {
  getProjects(): Project[] {
    const alreadySeeded = localStorage.getItem(KEYS.seeded) === '1';
    const stored = safeReadJson<Project[]>(KEYS.projects, []);
    if (!alreadySeeded && stored.length === 0) {
      const demo = createSeedProject();
      safeWriteJson(KEYS.projects, [demo]);
      localStorage.setItem(KEYS.seeded, '1');
      return [demo];
    }
    return stored;
  },

  saveProjects(projects: Project[]): void {
    localStorage.setItem(KEYS.seeded, '1');
    safeWriteJson(KEYS.projects, projects);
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
      return localStorage.getItem(KEYS.activeProject);
    } catch {
      return null;
    }
  },

  saveActiveProjectId(projectId: string | null): void {
    try {
      if (projectId) {
        localStorage.setItem(KEYS.activeProject, projectId);
      } else {
        localStorage.removeItem(KEYS.activeProject);
      }
    } catch {
      // ignore
    }
  },
};
