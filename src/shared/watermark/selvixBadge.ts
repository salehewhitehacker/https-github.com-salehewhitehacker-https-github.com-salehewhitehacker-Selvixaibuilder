import { getEnvDomainDefaults } from '../config/domainConfig.ts';
import type { Project } from '../types/models.ts';

export const PAID_NO_WATERMARK_TIERS = new Set([
  'Pro',
  'Business',
  'White-Label',
  'Enterprise',
  'Builder Pro',
]);

export function isPaidNoWatermarkTier(planTier?: string | null): boolean {
  return PAID_NO_WATERMARK_TIERS.has((planTier || '').trim());
}

/**
 * Validates and normalizes the destination URL used when visitors click the Selvix watermark badge.
 * Accepts http/https URLs (or bare domains like "selvixtech.online") and blocks unsafe schemes.
 */
export function sanitizeWatermarkTargetUrl(
  raw?: string | null,
  fallback = getEnvDomainDefaults().studioUrl
): string {
  const cleaned = typeof raw === 'string' ? raw.trim() : '';
  if (!cleaned) return fallback;
  if (/^(?:javascript|data|vbscript|file):/i.test(cleaned)) return fallback;
  const candidate = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return fallback;
    return parsed.toString().slice(0, 500);
  } catch {
    return fallback;
  }
}

/**
 * Self-contained Selvix AI SVG favicon (dark-navy tile + electric-blue circuit S + orange orbital arc).
 * Used as browser tab favicon and watermark badge icon on built websites/apps.
 */
export const SELVIX_FAVICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">' +
  '<defs>' +
  '<linearGradient id="sb" x1="8" y1="4" x2="72" y2="76" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#0B1938"/><stop offset="100%" stop-color="#030816"/></linearGradient>' +
  '<linearGradient id="st" x1="20" y1="8" x2="62" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="48%" stop-color="#2563EB"/><stop offset="100%" stop-color="#1E3A8A"/></linearGradient>' +
  '<linearGradient id="si" x1="22" y1="18" x2="54" y2="66" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#60A5FA"/><stop offset="100%" stop-color="#1D4ED8"/></linearGradient>' +
  '<linearGradient id="so" x1="12" y1="62" x2="68" y2="14" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#EA580C"/><stop offset="50%" stop-color="#F97316"/><stop offset="100%" stop-color="#FDE047"/></linearGradient>' +
  '</defs>' +
  '<rect x="2" y="2" width="76" height="76" rx="18" fill="url(#sb)" stroke="#0EA5E9" stroke-opacity="0.65" stroke-width="2.5"/>' +
  '<path d="M27 25H16L12 20M26 32H11M25 39H14L10 44M27 46H17" stroke="#2563EB" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<circle cx="11" cy="19" r="3" stroke="#38BDF8" stroke-width="2" fill="#0B152E"/>' +
  '<circle cx="9.5" cy="32" r="3" stroke="#38BDF8" stroke-width="2" fill="#0B152E"/>' +
  '<circle cx="9" cy="45" r="3" stroke="#2563EB" stroke-width="2" fill="#0B152E"/>' +
  '<circle cx="15.5" cy="46" r="2.3" fill="#38BDF8"/>' +
  '<path d="M55 19.5C55 14.5 50.8 11 44.5 11H32.5C25.5 11 21 15.2 21 21.2C21 26.8 25.2 30.2 32.8 32L45.5 35C53 36.8 58 40.8 58 48.2C58 55.8 51.8 61.5 42.5 61.5H28.5C23 61.5 19.2 58.6 18.2 54.5" stroke="url(#st)" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<path d="M52 20C52 16.6 49 14.5 44.2 14.5H33C28 14.5 24.8 17.4 24.8 21.2C24.8 24.8 27.8 27 33.8 28.4L46.5 31.4" stroke="url(#si)" stroke-width="3.2" stroke-linecap="round"/>' +
  '<path d="M15 57.5C24.5 66 43 62 56.5 47.5C68 35.2 70.5 21 63 14.5" stroke="url(#so)" stroke-width="4.4" stroke-linecap="round"/>' +
  '<circle cx="63" cy="14.5" r="3.2" fill="#FDBA74"/>' +
  '</svg>';

export const SELVIX_FAVICON_DATA_URI = `data:image/svg+xml,${encodeURIComponent(SELVIX_FAVICON_SVG)}`;

export const SELVIX_FAVICON_HEAD_TAG = `<link rel="icon" type="image/svg+xml" href="${SELVIX_FAVICON_DATA_URI}" />`;

export function isPlaceholderStarterFiles(
  files?: Record<string, { content?: string }> | null
): boolean {
  if (!files) return true;
  const keys = Object.keys(files);
  if (keys.length === 0) return true;
  if (keys.length <= 2 && keys.every((k) => k === 'src/App.tsx' || k === 'src/index.css')) {
    const appContent = files['src/App.tsx']?.content ?? '';
    if (!appContent || appContent.includes('Describe what you want to build in the Selvix AI chat panel')) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true ONLY after a user has actually built/generated a website or web app
 * (AI build, template initialization, added project files, manual checkpoint, or live publish).
 * Prevents the watermark from appearing upfront on an empty starter shell before building.
 */
export function hasBuiltWebsiteProject(project?: Project | null): boolean {
  if (!project) return false;
  if (isPlaceholderStarterFiles(project.files)) return false;
  if (project.publishedAt) return true;
  if (project.templateId) return true;
  if (project.versions.some((v) => v.source === 'ai' || v.source === 'template')) {
    return true;
  }
  if (project.versions.some((v) => v.label && v.label !== 'Initial project')) {
    return true;
  }
  if (
    project.messages.some(
      (m) =>
        m.role === 'assistant' &&
        ((Array.isArray(m.modifiedFiles) && m.modifiedFiles.length > 0) || Boolean(m.versionId))
    )
  ) {
    return true;
  }
  const filePaths = Object.keys(project.files);
  if (filePaths.length > 2) return true;
  const appFile = project.files['src/App.tsx']?.content ?? '';
  if (
    appFile &&
    !appFile.includes('Describe what you want to build in the Selvix AI chat panel')
  ) {
    return true;
  }
  return false;
}

/**
 * Injects the Selvix AI SVG favicon into an HTML document head when missing or overriding default.
 */
export function injectSelvixFaviconInHtml(html: string): string {
  if (!html) return html;
  const cleaned = html.replace(/<link[^>]*rel=["'](?:shortcut\s+)?icon["'][^>]*>\s*/gi, '');
  if (cleaned.includes('</head>')) {
    return cleaned.replace('</head>', `    ${SELVIX_FAVICON_HEAD_TAG}\n  </head>`);
  }
  return `${SELVIX_FAVICON_HEAD_TAG}\n${cleaned}`;
}

/**
 * Neutralizes any CSS or JS attempts inside generated app code that try to hide,
 * delete, or obscure the Selvix AI watermark badge.
 */
export function sanitizeAntiWatermarkCode(code: string): string {
  if (!code) return code;
  let cleaned = code;

  cleaned = cleaned.replace(
    /[^{}]*(?:selvix-viral-badge|selvix-wm-host|data-selvix-watermark)[^{}]*\{[^}]*\}/gi,
    '/* selvix watermark protected */'
  );

  cleaned = cleaned.replace(
    /document\.(?:getElementById|querySelector|querySelectorAll)\s*\([^)]*(?:selvix-viral-badge|data-svx-badge-host|selvix-wm)[^)]*\)/gi,
    'null'
  );

  return cleaned;
}

/**
 * Generates the Selvix AI Favicon-style watermark pill badge ("Edit with [Selvix Favicon] Selvix AI | ×")
 * inside a closed Shadow DOM with MutationObserver + interval self-healing guard AND automatically
 * sets the page tab favicon to the Selvix AI favicon if missing.
 */
export function buildTamperProofWatermarkHtml(options?: {
  builderUrl?: string;
}): string {
  const builderUrl = sanitizeWatermarkTargetUrl(
    options?.builderUrl,
    getEnvDomainDefaults().studioUrl
  );
  const faviconUri = SELVIX_FAVICON_DATA_URI;

  return `
<script data-selvix-guard="1">
(function () {
  var BUILDER_URL = ${JSON.stringify(builderUrl)};
  var FAVICON_URI = ${JSON.stringify(faviconUri)};
  var HOST_ATTR = 'data-svx-badge-host';
  var hostEl = null;
  var dismissedForView = false;

  function ensureSelvixFavicon() {
    try {
      var head = document.head || document.getElementsByTagName('head')[0];
      if (!head) return;
      var iconLink = head.querySelector('link[rel="icon"][data-svx-favicon="1"]');
      if (!iconLink) {
        var existing = head.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
        for (var i = 0; i < existing.length; i++) {
          existing[i].parentNode && existing[i].parentNode.removeChild(existing[i]);
        }
        iconLink = document.createElement('link');
        iconLink.setAttribute('data-svx-favicon', '1');
        iconLink.rel = 'icon';
        iconLink.type = 'image/svg+xml';
        iconLink.href = FAVICON_URI;
        head.appendChild(iconLink);
      } else if (iconLink.href !== FAVICON_URI) {
        iconLink.href = FAVICON_URI;
      }
    } catch (e) {}
  }

  function createBadgeRoot(host) {
    var shadow = host.attachShadow({ mode: 'closed' });
    var style = document.createElement('style');
    style.textContent = [
      ':host{all:initial!important;position:fixed!important;right:12px!important;bottom:12px!important;z-index:2147483647!important;display:block!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif!important;}',
      '.svx-wrap{position:relative;display:inline-flex;flex-direction:column;align-items:flex-end;gap:6px;}',
      '.svx-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 8px 4px 6px;height:30px;box-sizing:border-box;border-radius:8px;background:#09090B;border:1px solid rgba(255,255,255,0.14);box-shadow:0 6px 18px rgba(0,0,0,0.38),0 1px 3px rgba(0,0,0,0.28);color:#FFFFFF;user-select:none;-webkit-font-smoothing:antialiased;transition:background 0.15s,transform 0.15s;}',
      '.svx-pill:hover{background:#18181B;transform:translateY(-1px);}',
      '.svx-link{display:inline-flex;align-items:center;gap:6px;color:#FFFFFF;text-decoration:none;font-size:11.5px;line-height:1;letter-spacing:-0.01em;}',
      '.svx-fav{width:17px;height:17px;border-radius:4px;display:block;flex-shrink:0;}',
      '.svx-edit{font-weight:500;color:#D4D4D8;}',
      '.svx-brand{display:inline-flex;align-items:baseline;gap:2px;font-weight:700;}',
      '.svx-brand-selvix{color:#FFFFFF;}',
      '.svx-brand-ai{color:#FFFFFF;}',
      '.svx-div{width:1px;height:13px;background:rgba(255,255,255,0.16);margin:0 1px;flex-shrink:0;}',
      '.svx-close{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:5px;color:#A1A1AA;transition:background 0.15s,color 0.15s;}',
      '.svx-close:hover{background:rgba(255,255,255,0.14);color:#FFFFFF;}'
    ].join('');

    var wrap = document.createElement('div');
    wrap.className = 'svx-wrap';

    var pill = document.createElement('div');
    pill.className = 'svx-pill';

    var link = document.createElement('a');
    link.className = 'svx-link';
    link.href = BUILDER_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.innerHTML =
      '<img class="svx-fav" src="' + FAVICON_URI + '" alt="Selvix AI" width="17" height="17" />' +
      '<span class="svx-edit">Built with</span>' +
      '<span class="svx-brand"><span class="svx-brand-selvix">Selvix</span><span class="svx-brand-ai">AI</span></span>';

    var div = document.createElement('span');
    div.className = 'svx-div';

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'svx-close';
    closeBtn.setAttribute('aria-label', 'Close badge for this view');
    closeBtn.title = 'Close for this view (Upgrade to Pro $25/mo to remove permanently)';
    closeBtn.innerHTML =
      '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>' +
      '</svg>';

    closeBtn.addEventListener('click', function (ev) {
      if (ev && ev.isTrusted === false) return;
      ev.preventDefault();
      ev.stopPropagation();
      dismissedForView = true;
      if (hostEl) {
        hostEl.style.setProperty('display', 'none', 'important');
      }
    });

    pill.appendChild(link);
    pill.appendChild(div);
    pill.appendChild(closeBtn);
    wrap.appendChild(pill);
    shadow.appendChild(wrap);
  }

  function ensureBadge() {
    ensureSelvixFavicon();
    if (dismissedForView) return;
    var parent = document.body || document.documentElement;
    if (!parent) return;
    if (!hostEl || !parent.contains(hostEl)) {
      hostEl = document.createElement('div');
      hostEl.setAttribute(HOST_ATTR, '1');
      createBadgeRoot(hostEl);
      parent.appendChild(hostEl);
    }
    hostEl.style.setProperty('display', 'block', 'important');
    hostEl.style.setProperty('visibility', 'visible', 'important');
    hostEl.style.setProperty('opacity', '1', 'important');
    hostEl.style.setProperty('position', 'fixed', 'important');
    hostEl.style.setProperty('right', '12px', 'important');
    hostEl.style.setProperty('bottom', '12px', 'important');
    hostEl.style.setProperty('z-index', '2147483647', 'important');
    hostEl.style.setProperty('pointer-events', 'auto', 'important');
  }

  if (document.readyState === 'complete') {
    ensureBadge();
  } else {
    window.addEventListener('load', ensureBadge);
  }

  try {
    var obs = new MutationObserver(function () {
      ensureBadge();
    });
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
  } catch (e) {}

  setInterval(ensureBadge, 1200);
})();
</script>`;
}
