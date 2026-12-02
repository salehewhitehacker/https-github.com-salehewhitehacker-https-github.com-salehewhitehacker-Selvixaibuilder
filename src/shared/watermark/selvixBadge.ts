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
 * Neutralizes any CSS or JS attempts inside generated app code that try to hide,
 * delete, or obscure the Selvix AI watermark badge.
 */
export function sanitizeAntiWatermarkCode(code: string): string {
  if (!code) return code;
  let cleaned = code;

  // Strip CSS blocks targeting selvix-viral-badge or selvix watermark hosts
  cleaned = cleaned.replace(
    /[^{}]*(?:selvix-viral-badge|selvix-wm-host|data-selvix-watermark)[^{}]*\{[^}]*\}/gi,
    '/* selvix watermark protected */'
  );

  // Neutralize JS DOM queries attempting to remove or hide links to builder.selvixtech.online or selvix-viral-badge
  cleaned = cleaned.replace(
    /document\.(?:getElementById|querySelector|querySelectorAll)\s*\([^)]*(?:selvix-viral-badge|selvixtech\.online|selvix-wm)[^)]*\)/gi,
    'null'
  );

  return cleaned;
}

/**
 * Generates the exact "Edit with [S] Selvix AI | ×" glowing neon-blue pill badge
 * inside a closed Shadow DOM with a MutationObserver + interval self-healing guard
 * so AI-generated CSS or JS cannot hide or remove it.
 *
 * Clicking "Edit with Selvix AI" opens builder.selvixtech.online.
 * Clicking "×" does NOT remove the badge on unpaid sites — instead it shows a
 * brief upgrade tooltip ("Upgrade to Pro ($25/mo) to remove watermark").
 */
export function buildTamperProofWatermarkHtml(options?: {
  builderUrl?: string;
}): string {
  const builderUrl = options?.builderUrl || 'https://builder.selvixtech.online';

  return `
<script data-selvix-guard="1">
(function () {
  var BUILDER_URL = ${JSON.stringify(builderUrl)};
  var HOST_ATTR = 'data-svx-badge-host';
  var hostEl = null;
  var dismissedForView = false;

  function createBadgeRoot(host) {
    var shadow = host.attachShadow({ mode: 'closed' });
    var style = document.createElement('style');
    style.textContent = [
      ':host{all:initial!important;position:fixed!important;right:12px!important;bottom:12px!important;z-index:2147483647!important;display:block!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif!important;}',
      '.svx-wrap{position:relative;display:inline-flex;flex-direction:column;align-items:flex-end;gap:6px;}',
      '.svx-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;height:24px;box-sizing:border-box;border-radius:9999px;background:linear-gradient(180deg,#08152C 0%,#030814 100%);border:1px solid rgba(14,165,233,0.78);box-shadow:0 0 10px rgba(14,165,233,0.38),0 4px 12px rgba(0,0,0,0.58);color:#FFFFFF;user-select:none;-webkit-font-smoothing:antialiased;}',
      '.svx-link{display:inline-flex;align-items:center;gap:4px;color:#FFFFFF;text-decoration:none;font-size:10.5px;line-height:1;letter-spacing:-0.01em;}',
      '.svx-edit{font-weight:500;color:#E2E8F0;}',
      '.svx-brand{display:inline-flex;align-items:baseline;gap:2px;font-weight:700;}',
      '.svx-brand-selvix{color:#FFFFFF;}',
      '.svx-brand-ai{color:#38BDF8;}',
      '.svx-div{width:1px;height:10px;background:rgba(255,255,255,0.2);margin:0 1px;flex-shrink:0;}',
      '.svx-close{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:9999px;color:#CBD5E1;transition:background 0.15s,color 0.15s;}',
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
      '<span class="svx-edit">Edit with</span>' +
      '<svg width="13" height="13" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="svxTop" x1="12" y1="6" x2="52" y2="36" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#22D3EE"/>' +
            '<stop offset="55%" stop-color="#0EA5E9"/>' +
            '<stop offset="100%" stop-color="#0284C7"/>' +
          '</linearGradient>' +
          '<linearGradient id="svxBot" x1="12" y1="30" x2="52" y2="58" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#FFA726"/>' +
            '<stop offset="55%" stop-color="#FF7A00"/>' +
            '<stop offset="100%" stop-color="#EA580C"/>' +
          '</linearGradient>' +
        '</defs>' +
        '<path d="M47 11H27C18.5 11 13 15.8 13 22.6C13 28.8 17.8 32.5 26.8 34.4L34.5 36C38.5 36.8 40.5 38.2 40.5 40.2C40.5 42.5 37.8 44 33 44H18L12 52.5C15.8 54.4 20.6 55.2 26.2 55.2H36.5C45.8 55.2 51.5 50 51.5 42.8C51.5 36.2 46.6 32.4 37.2 30.5L29.5 28.9C25.5 28.1 23.6 26.7 23.6 24.7C23.6 22.4 26.2 21 31 21H42.5L47 11Z" fill="url(#svxTop)"/>' +
        '<path d="M35.5 30.2C45.8 32.1 51.5 36.1 51.5 42.8C51.5 50 45.8 55.2 36.5 55.2H24.5C18.8 55.2 14.4 53.6 11.5 51L17.5 42.8C20.2 44.5 23.5 45.3 27.5 45.3H34.5C38.8 45.3 41.2 43.8 41.2 41.3C41.2 38.9 38.9 37.4 34 36.4L27 35C22.5 34.1 19 32.4 16.8 29.8L35.5 30.2Z" fill="url(#svxBot)"/>' +
      '</svg>' +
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureBadge);
  } else {
    ensureBadge();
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
