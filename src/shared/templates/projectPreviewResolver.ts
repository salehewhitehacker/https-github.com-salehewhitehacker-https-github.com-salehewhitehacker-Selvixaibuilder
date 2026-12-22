import type { PlatformTemplateSummary, Project } from '../types/models.ts';

function tokenize(input?: string | null): string[] {
  if (!input) return [];
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

/**
 * Resolves the best preview thumbnail for a user project using the Admin
 * Template & Preview Image Management System (`platform_templates`).
 *
 * Priority:
 * 1. Latest admin-managed preview image for the project's exact `templateId`.
 * 2. Project's own saved `previewImage`.
 * 3. Best keyword match among active templates that have a `previewImage`.
 */
export function resolveProjectPreviewImage(
  project: Pick<Project, 'name' | 'description' | 'lastPrompt' | 'templateId' | 'previewImage'>,
  templatesCatalog?: PlatformTemplateSummary[] | null
): string | null {
  const catalog = Array.isArray(templatesCatalog) ? templatesCatalog : [];
  const withImage = catalog.filter(
    (tpl) => typeof tpl.previewImage === 'string' && tpl.previewImage.trim().length > 0
  );

  // 1. Live admin image if created from a template
  if (project.templateId) {
    const exactTpl = withImage.find((tpl) => tpl.id === project.templateId);
    if (exactTpl?.previewImage) {
      return exactTpl.previewImage.trim();
    }
  }

  // 2. Explicit previewImage saved on project
  if (typeof project.previewImage === 'string' && project.previewImage.trim().length > 0) {
    return project.previewImage.trim();
  }

  // 3. Match AI-generated project keywords against active templates with preview images
  if (withImage.length === 0) return null;
  const projectTokens = new Set([
    ...tokenize(project.name),
    ...tokenize(project.description),
    ...tokenize(project.lastPrompt),
  ]);

  let bestTpl: PlatformTemplateSummary | null = null;
  let bestScore = 0;

  for (const tpl of withImage) {
    const tplTokens = new Set([
      ...tokenize(tpl.name),
      ...tokenize(tpl.category),
      ...tokenize(tpl.description),
    ]);
    let score = 0;
    for (const token of projectTokens) {
      if (tplTokens.has(token)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTpl = tpl;
    }
  }

  if (bestTpl?.previewImage && bestScore > 0) {
    return bestTpl.previewImage.trim();
  }

  // Fallback to the first active template preview image so created projects always display a managed thumbnail
  return withImage[0]?.previewImage?.trim() || null;
}
