import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AIFileMutation,
  AIImplementationPlan,
  AIUsageRecord,
  ConversationMessage,
  DatabaseTargetId,
  GeneratedFile,
  LinkAccessPermission,
  Project,
  ProjectCollaborator,
  ProjectStackId,
  ProjectVersion,
  ProjectVisibility,
  TemplateDefinition,
  UserProfile,
} from '../../shared/types/models.ts';
import { inferFileLanguage } from '../../shared/runtime/stackCatalog.ts';
import {
  localProjectStorage,
  type WorkspaceSettings,
} from '../services/projectStorage.ts';
import { isPlaceholderStarterFiles } from '../../shared/watermark/selvixBadge.ts';
import { saveSharedProjectFilesApi } from '../services/platformApi.ts';

export function slugifySubdomain(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || 'selvix-app';
}

function inferLanguage(path: string) {
  return inferFileLanguage(path);
}

function dedupeProjectsById(list: Project[]): Project[] {
  const byId = new Map<string, Project>();
  for (const proj of list) {
    if (!proj || !proj.id) continue;
    const existing = byId.get(proj.id);
    if (!existing) {
      byId.set(proj.id, proj);
      continue;
    }
    const existingScore =
      (existing.isShared ? 0 : 1000) +
      (existing.messages?.length ?? 0) * 10 +
      Object.keys(existing.files ?? {}).length;
    const nextScore =
      (proj.isShared ? 0 : 1000) +
      (proj.messages?.length ?? 0) * 10 +
      Object.keys(proj.files ?? {}).length;
    const existingTime = Date.parse(existing.updatedAt) || 0;
    const nextTime = Date.parse(proj.updatedAt) || 0;
    if (nextScore > existingScore || (nextScore === existingScore && nextTime > existingTime)) {
      byId.set(proj.id, proj);
    }
  }
  return Array.from(byId.values());
}

function sanitizeLoadedProjects(list: Project[]): Project[] {
  return dedupeProjectsById(list).map((proj) => {
    if (
      !proj.templateId &&
      !proj.publishedAt &&
      !proj.lastPrompt &&
      proj.messages.length === 0 &&
      proj.versions.length === 0 &&
      isPlaceholderStarterFiles(proj.files)
    ) {
      return {
        ...proj,
        files: {},
        versions: proj.versions.filter((v) => v.label !== 'Initial project'),
      };
    }
    return proj;
  });
}

export function useProjects() {
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    localProjectStorage.getUserProfile()
  );
  const loadedUidRef = useRef<string>(userProfile.id);

  const [projects, setProjects] = useState<Project[]>(() =>
    sanitizeLoadedProjects(localProjectStorage.getProjects(userProfile.id))
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    const initial = localProjectStorage.getProjects(userProfile.id);
    const savedId = localProjectStorage.getActiveProjectId(userProfile.id);
    if (savedId && initial.some((p) => p.id === savedId)) {
      return savedId;
    }
    return initial[0]?.id ?? null;
  });
  const [usageRecords, setUsageRecords] = useState<AIUsageRecord[]>(() =>
    localProjectStorage.getUsageRecords(userProfile.id)
  );
  const [settings, setSettings] = useState<WorkspaceSettings>(() =>
    localProjectStorage.getSettings()
  );

  // When authenticated user changes (signup/login/switch), load that user's isolated project history cleanly
  useEffect(() => {
    if (loadedUidRef.current === userProfile.id) return;
    const nextProjects = sanitizeLoadedProjects(localProjectStorage.getProjects(userProfile.id));
    const savedId = localProjectStorage.getActiveProjectId(userProfile.id);
    const nextUsage = localProjectStorage.getUsageRecords(userProfile.id);

    loadedUidRef.current = userProfile.id;
    setProjects(nextProjects);
    setActiveProjectId(
      savedId && nextProjects.some((p) => p.id === savedId)
        ? savedId
        : nextProjects[0]?.id ?? null
    );
    setUsageRecords(nextUsage);
  }, [userProfile.id]);

  useEffect(() => {
    if (loadedUidRef.current !== userProfile.id) return;
    localProjectStorage.saveProjects(projects, userProfile.id);
  }, [projects, userProfile.id]);

  useEffect(() => {
    if (loadedUidRef.current !== userProfile.id) return;
    localProjectStorage.saveActiveProjectId(activeProjectId, userProfile.id);
  }, [activeProjectId, userProfile.id]);

  useEffect(() => {
    if (loadedUidRef.current !== userProfile.id) return;
    localProjectStorage.saveUsageRecords(usageRecords, userProfile.id);
  }, [usageRecords, userProfile.id]);

  useEffect(() => {
    localProjectStorage.saveUserProfile(userProfile);
  }, [userProfile]);

  useEffect(() => {
    localProjectStorage.saveSettings(settings);
  }, [settings]);

  const uniqueProjects = useMemo(() => dedupeProjectsById(projects), [projects]);

  const activeProject = useMemo(
    () => uniqueProjects.find((p) => p.id === activeProjectId) ?? null,
    [uniqueProjects, activeProjectId]
  );

  const createBlankProject = useCallback(
    (name = 'Untitled App', description = 'Custom React application'): Project => {
      const now = new Date().toISOString();
      const files: Record<string, GeneratedFile> = {};
      const newProject: Project = {
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: userProfile.id,
        name,
        description,
        subdomainSlug: `${slugifySubdomain(name)}-${Math.random().toString(36).slice(2, 5)}`,
        visibility: 'private',
        linkAccess: 'view',
        collaborators: [],
        files,
        messages: [],
        versions: [],
        starred: false,
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [newProject, ...prev.filter((p) => p.id !== newProject.id)]);
      setActiveProjectId(newProject.id);
      return newProject;
    },
    [userProfile.id]
  );

  const createProjectFromTemplate = useCallback(
    (template: TemplateDefinition): Project => {
      const now = new Date().toISOString();
      const files = structuredClone(template.files);
      const newProject: Project = {
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: userProfile.id,
        name: template.name,
        description: template.description,
        templateId: template.id,
        previewImage: template.previewImage,
        subdomainSlug: `${slugifySubdomain(template.name)}-${Math.random().toString(36).slice(2, 5)}`,
        visibility: 'private',
        linkAccess: 'view',
        collaborators: [],
        files,
        messages: [
          {
            id: `msg-tpl-${Date.now()}`,
            role: 'assistant',
            content: `Initialized "${template.name}" starter template. You can customize layouts, copy, or add features using natural language prompts or edit any file in the code editor.`,
            createdAt: now,
          },
        ],
        versions: [
          {
            id: `ver-${Date.now()}`,
            label: `Template: ${template.name}`,
            source: 'template',
            createdAt: now,
            files: structuredClone(files),
          },
        ],
        starred: false,
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [newProject, ...prev.filter((p) => p.id !== newProject.id)]);
      setActiveProjectId(newProject.id);
      return newProject;
    },
    [userProfile.id]
  );

  const updateProjectFiles = useCallback(
    (
      projectId: string,
      mutations: AIFileMutation[],
      snapshotLabel?: string,
      source: 'ai' | 'manual' = 'manual',
      customVersionId?: string
    ): string | undefined => {
      const now = new Date().toISOString();
      const createdVersionId = snapshotLabel
        ? customVersionId || `ver-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
        : undefined;
      let updatedSharedFiles: Record<string, GeneratedFile> | null = null;
      setProjects((prev) =>
        prev.map((proj) => {
          if (proj.id !== projectId) return proj;
          const nextFiles = { ...proj.files };
          for (const m of mutations) {
            if (m.action === 'delete') {
              delete nextFiles[m.path];
            } else {
              nextFiles[m.path] = {
                path: m.path,
                content: m.content,
                language: inferLanguage(m.path),
                updatedAt: now,
              };
            }
          }

          if (proj.isShared && mutations.length > 0 && proj.sharedRole !== 'viewer') {
            updatedSharedFiles = nextFiles;
          }

          const nextVersions: ProjectVersion[] =
            snapshotLabel && createdVersionId
              ? [
                  {
                    id: createdVersionId,
                    label: snapshotLabel,
                    source,
                    createdAt: now,
                    files: structuredClone(nextFiles),
                  },
                  ...proj.versions,
                ].slice(0, 20)
              : proj.versions;

          return {
            ...proj,
            files: nextFiles,
            versions: nextVersions,
            updatedAt: now,
          };
        })
      );
      if (updatedSharedFiles) {
        saveSharedProjectFilesApi(projectId, updatedSharedFiles).catch(() => {});
      }
      return createdVersionId;
    },
    []
  );

  const saveSingleFile = useCallback(
    (projectId: string, path: string, content: string, createSnapshot = false) => {
      updateProjectFiles(
        projectId,
        [{ path, action: 'update', content }],
        createSnapshot ? `Saved ${path}` : undefined,
        'manual'
      );
    },
    [updateProjectFiles]
  );

  const deleteSingleFile = useCallback(
    (projectId: string, path: string) => {
      updateProjectFiles(projectId, [{ path, action: 'delete', content: '' }], `Deleted ${path}`, 'manual');
    },
    [updateProjectFiles]
  );

  const appendMessages = useCallback((projectId: string, newMessages: ConversationMessage[]) => {
    const now = new Date().toISOString();
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== projectId) return proj;
        const lastUserMsg = [...newMessages].reverse().find((m) => m.role === 'user');
        return {
          ...proj,
          messages: [...proj.messages, ...newMessages],
          lastPrompt: lastUserMsg ? lastUserMsg.content : proj.lastPrompt,
          updatedAt: now,
        };
      })
    );
  }, []);

  const updateMessageFeedback = useCallback(
    (projectId: string, messageId: string, feedback: 'up' | 'down' | undefined) => {
      setProjects((prev) =>
        prev.map((proj) => {
          if (proj.id !== projectId) return proj;
          return {
            ...proj,
            messages: proj.messages.map((m) =>
              m.id === messageId ? { ...m, feedback } : m
            ),
          };
        })
      );
    },
    []
  );

  const updateMessagePlanSpec = useCallback(
    (projectId: string, messageId: string, planSpec: AIImplementationPlan) => {
      setProjects((prev) =>
        prev.map((proj) => {
          if (proj.id !== projectId) return proj;
          return {
            ...proj,
            messages: proj.messages.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    planSpec,
                    plan: planSpec.implementationSteps.map((s) => s.title),
                  }
                : m
            ),
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    []
  );

  const restoreVersion = useCallback((projectId: string, versionId: string) => {
    const now = new Date().toISOString();
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== projectId) return proj;
        const target = proj.versions.find((v) => v.id === versionId);
        if (!target) return proj;
        const restoredFiles = structuredClone(target.files);
        return {
          ...proj,
          files: restoredFiles,
          versions: [
            {
              id: `ver-${Date.now()}`,
              label: `Restored: ${target.label}`,
              source: 'manual' as const,
              createdAt: now,
              files: structuredClone(restoredFiles),
            },
            ...proj.versions,
          ].slice(0, 20),
          updatedAt: now,
        };
      })
    );
  }, []);

  const renameProject = useCallback((projectId: string, newName: string) => {
    const clean = newName.trim();
    if (!clean) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, name: clean, updatedAt: new Date().toISOString() } : p
      )
    );
  }, []);

  const toggleStarProject = useCallback((projectId: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, starred: !p.starred } : p))
    );
  }, []);

  const deleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== projectId);
        if (activeProjectId === projectId) {
          setActiveProjectId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeProjectId]
  );

  const logAIUsage = useCallback((record: Omit<AIUsageRecord, 'id' | 'userId' | 'createdAt'>) => {
    const entry: AIUsageRecord = {
      ...record,
      id: `usage-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      userId: userProfile.id,
      createdAt: new Date().toISOString(),
    };
    setUsageRecords((prev) => [entry, ...prev].slice(0, 100));
  }, [userProfile.id]);

  const updateProjectSharing = useCallback(
    (
      projectId: string,
      updates: {
        visibility?: ProjectVisibility;
        linkAccess?: LinkAccessPermission;
        collaborators?: ProjectCollaborator[];
      }
    ) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                ...updates,
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
    },
    []
  );

  const updateProjectSubdomain = useCallback((projectId: string, slug: string) => {
    const cleanSlug = slugifySubdomain(slug);
    const now = new Date().toISOString();
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              subdomainSlug: cleanSlug,
              publishedAt: now,
              updatedAt: now,
            }
          : p
      )
    );
  }, []);

  const updateProjectStack = useCallback(
    (
      projectId: string,
      targetStack?: ProjectStackId,
      targetDatabase?: DatabaseTargetId
    ) => {
      const now = new Date().toISOString();
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                ...(targetStack !== undefined ? { targetStack } : {}),
                ...(targetDatabase !== undefined ? { targetDatabase } : {}),
                updatedAt: now,
              }
            : p
        )
      );
    },
    []
  );

  const mergeOwnedProjectsFromServer = useCallback(
    (serverProjects: Project[], targetUid: string, deletedIds?: Set<string>) => {
      if (!targetUid || targetUid !== userProfile.id) return;
      if (!Array.isArray(serverProjects) || serverProjects.length === 0) return;

      setProjects((prev) => {
        const sharedProjects = prev.filter((p) => p.isShared);
        const localOwnedMap = new Map<string, Project>();
        for (const p of prev) {
          if (!p.isShared) localOwnedMap.set(p.id, p);
        }

        const mergedOwnedMap = new Map<string, Project>();

        for (const remote of serverProjects) {
          if (deletedIds?.has(remote.id)) continue;
          const local = localOwnedMap.get(remote.id);
          if (!local) {
            mergedOwnedMap.set(remote.id, remote);
            continue;
          }

          const remoteTime = Date.parse(remote.updatedAt) || 0;
          const localTime = Date.parse(local.updatedAt) || 0;
          const preferLocal = localTime >= remoteTime;

          // Union messages chronologically by ID so no prompt or AI reply is ever lost
          const msgMap = new Map<string, ConversationMessage>();
          for (const m of remote.messages ?? []) {
            msgMap.set(m.id, m);
          }
          for (const m of local.messages ?? []) {
            const existing = msgMap.get(m.id);
            msgMap.set(m.id, existing ? { ...existing, ...m } : m);
          }
          const mergedMessages = Array.from(msgMap.values()).sort(
            (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
          );

          // Union versions newest-first by ID
          const verMap = new Map<string, ProjectVersion>();
          for (const v of remote.versions ?? []) {
            verMap.set(v.id, v);
          }
          for (const v of local.versions ?? []) {
            verMap.set(v.id, v);
          }
          const mergedVersions = Array.from(verMap.values())
            .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
            .slice(0, 20);

          const primary = preferLocal ? local : remote;
          const secondary = preferLocal ? remote : local;
          const primaryFilesCount = Object.keys(primary.files ?? {}).length;

          mergedOwnedMap.set(remote.id, {
            ...secondary,
            ...primary,
            files:
              primaryFilesCount > 0 ? primary.files : secondary.files,
            messages: mergedMessages,
            versions: mergedVersions,
            starred: Boolean(local.starred || remote.starred),
            lastPrompt:
              primary.lastPrompt ||
              secondary.lastPrompt ||
              [...mergedMessages].reverse().find((m) => m.role === 'user')?.content,
          });
        }

        // Preserve any purely local projects created on this device before sync completed
        for (const [id, local] of localOwnedMap.entries()) {
          if (!mergedOwnedMap.has(id) && !deletedIds?.has(id)) {
            mergedOwnedMap.set(id, local);
          }
        }

        const mergedOwned = sanitizeLoadedProjects(
          Array.from(mergedOwnedMap.values()).sort(
            (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)
          )
        );
        const ownedIdSet = new Set(mergedOwned.map((p) => p.id));
        const uniqueShared = dedupeProjectsById(
          sharedProjects.filter((p) => !ownedIdSet.has(p.id))
        );

        return dedupeProjectsById([...mergedOwned, ...uniqueShared]);
      });

      setActiveProjectId((curr) => {
        if (curr) return curr;
        const firstNonDeleted = serverProjects.find((p) => !deletedIds?.has(p.id));
        return firstNonDeleted?.id ?? curr;
      });
    },
    [userProfile.id]
  );

  const mergeSharedProjects = useCallback((sharedList: Project[]) => {
    setProjects((prev) => {
      const owned = dedupeProjectsById(prev.filter((p) => !p.isShared));
      const ownedIds = new Set(owned.map((p) => p.id));
      const existingSharedMap = new Map(
        prev.filter((p) => p.isShared).map((p) => [p.id, p])
      );
      const nextShared = dedupeProjectsById(
        sharedList
          .filter((sp) => !ownedIds.has(sp.id))
          .map((sp) => {
            const prevCopy = existingSharedMap.get(sp.id);
            return prevCopy
              ? {
                  ...sp,
                  starred: prevCopy.starred,
                  messages:
                    prevCopy.messages.length > sp.messages.length
                      ? prevCopy.messages
                      : sp.messages,
                }
              : sp;
          })
      );
      return dedupeProjectsById([...owned, ...nextShared]);
    });
  }, []);

  const upsertSharedProject = useCallback((sharedProj: Project) => {
    setProjects((prev) => {
      const others = prev.filter((p) => p.id !== sharedProj.id);
      return dedupeProjectsById([sharedProj, ...others]);
    });
    setActiveProjectId(sharedProj.id);
  }, []);

  const clearAllLocalData = useCallback(() => {
    localStorage.clear();
    const fresh = sanitizeLoadedProjects(localProjectStorage.getProjects(userProfile.id));
    setProjects(fresh);
    setActiveProjectId(fresh[0]?.id ?? null);
    setUsageRecords([]);
  }, [userProfile.id]);

  return {
    projects: uniqueProjects,
    activeProject,
    activeProjectId,
    setActiveProjectId,
    usageRecords,
    userProfile,
    setUserProfile,
    settings,
    setSettings,
    createBlankProject,
    createProjectFromTemplate,
    updateProjectFiles,
    saveSingleFile,
    deleteSingleFile,
    appendMessages,
    updateMessageFeedback,
    updateMessagePlanSpec,
    restoreVersion,
    renameProject,
    toggleStarProject,
    deleteProject,
    updateProjectSharing,
    updateProjectSubdomain,
    updateProjectStack,
    mergeOwnedProjectsFromServer,
    mergeSharedProjects,
    upsertSharedProject,
    logAIUsage,
    clearAllLocalData,
  };
}
