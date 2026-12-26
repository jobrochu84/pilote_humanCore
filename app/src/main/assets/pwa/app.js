/**
 * HumanCore — Mobile-First PWA Application Controller (Pilot)
 * 100% Client-Side, Offline-Ready, Honest Local Documentation
 * Rules enforced:
 *  - Minimum 3 mandatory camera-only stage photos (Start, In Progress, Finish)
 *  - Gallery allowed ONLY for the finished work photo
 *  - Random 4-digit session challenge code displayed during capture
 *  - Mandatory signed artisan declaration checkbox
 *  - No QR code / no verification URL until tryhumancore.ca/verify exists
 *  - Dedicated Privacy screen with storage info, visibility, full wipe, and pre-share consent
 */
(function () {
  'use strict';

  const STORAGE_CERTS_KEY = 'humancore_certificates_v1';
  const STORAGE_PREFS_KEY = 'humancore_prefs_v1';
  const CONTACT_EMAIL = 'info@tryhumancore.ca';
  const CATEGORIES = ['craft', 'visual_art', 'photography', 'culinary', 'other'];
  const REQUIRED_STAGES = ['start', 'progress', 'finish'];

  const state = {
    lang: 'fr',
    theme: 'dark',
    privacyConsent: false,
    privacyConsentAt: null,
    view: 'home', // 'home' | 'create' | 'certificate' | 'privacy' | 'about'
    returnToCreate: false,
    selectedCertId: null,
    certificates: [],
    draft: null,
    isGenerating: false
  };

  function generateChallengeCode() {
    const buf = new Uint16Array(1);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(buf);
    } else {
      buf[0] = Math.floor(Math.random() * 10000);
    }
    return String(1000 + (buf[0] % 9000));
  }

  function createEmptyDraft() {
    return {
      step: 1,
      challengeCode: generateChallengeCode(),
      stages: {
        start: null,
        progress: null,
        finish: null,
        extra: null
      },
      mainPhoto: null,
      artisanName: '',
      title: '',
      category: 'craft',
      location: '',
      note: '',
      declarationAccepted: false,
      consentAccepted: Boolean(state.privacyConsent)
    };
  }

  function countRequiredStages(draft) {
    return REQUIRED_STAGES.reduce((acc, k) => acc + (draft.stages[k] ? 1 : 0), 0);
  }

  function hasAnyStagePhoto(draft) {
    return countRequiredStages(draft) > 0 || Boolean(draft.stages.extra);
  }

  // Translation helper
  function t(key) {
    const dict = window.HUMANCORE_I18N[state.lang] || window.HUMANCORE_I18N.fr;
    return dict[key] || key;
  }

  // Escape HTML safely for user-entered fields
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Pre-filled demo dossier shown automatically when no personal dossier exists yet
  function getDemoCertificate() {
    return {
      id: 'HC-2026-0418',
      isDemo: true,
      artisanName: t('demo_artisan'),
      title: t('demo_title'),
      category: 'craft',
      location: t('demo_location'),
      note: t('demo_note'),
      challengeCode: '4827',
      declarationAccepted: true,
      mainPhoto: './assets/demo-bowl-main.jpg',
      stagePhotos: [
        { key: 'start', src: './assets/demo-bowl-wip.jpg', demoCaptionKey: 'demo_stage_start' },
        { key: 'progress', src: './assets/demo-bowl-wip.jpg', demoCaptionKey: 'demo_stage_progress' },
        { key: 'finish', src: './assets/demo-bowl-main.jpg', demoCaptionKey: 'demo_stage_finish' }
      ],
      sha256: 'e3b94c7a81f06d2e4c9a15b8d0734f6e29c5a184b7d20e6f8c31a5490b2e7f14',
      createdAt: '2026-03-14T15:42:19.000Z'
    };
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.lang === 'fr' || parsed.lang === 'en') state.lang = parsed.lang;
        if (parsed.theme === 'dark' || parsed.theme === 'light') state.theme = parsed.theme;
        if (typeof parsed.privacyConsent === 'boolean') state.privacyConsent = parsed.privacyConsent;
        if (typeof parsed.privacyConsentAt === 'string') state.privacyConsentAt = parsed.privacyConsentAt;
      }
    } catch (_) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        STORAGE_PREFS_KEY,
        JSON.stringify({
          lang: state.lang,
          theme: state.theme,
          privacyConsent: state.privacyConsent,
          privacyConsentAt: state.privacyConsentAt
        })
      );
    } catch (_) {}
  }

  function loadCertificates() {
    try {
      const raw = localStorage.getItem(STORAGE_CERTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) state.certificates = parsed;
      }
    } catch (_) {
      state.certificates = [];
    }
  }

  function saveCertificates() {
    try {
      localStorage.setItem(STORAGE_CERTS_KEY, JSON.stringify(state.certificates));
      return true;
    } catch (_) {
      showToast(t('toast_storage_full'));
      return false;
    }
  }

  function applyThemeAndLang() {
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.setAttribute('lang', state.lang);
    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'light' ? '#FAF9F6' : '#0F1115');
    }
    if (window.HumanCoreNative && typeof window.HumanCoreNative.onThemeChanged === 'function') {
      window.HumanCoreNative.onThemeChanged(state.theme === 'dark');
    }

    document.querySelectorAll('[data-lang-opt]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-lang-opt') === state.lang);
    });
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  async function copyToClipboard(text, successMsg) {
    try {
      if (window.HumanCoreNative && typeof window.HumanCoreNative.copyText === 'function') {
        window.HumanCoreNative.copyText(text);
        showToast(successMsg);
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch (_) {}
    document.body.removeChild(ta);
  }

  function formatDateTime(iso) {
    const d = new Date(iso);
    const locale = state.lang === 'en' ? 'en-CA' : 'fr-CA';
    try {
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).format(d);
    } catch (_) {
      return d.toISOString().replace('T', ' ').slice(0, 19);
    }
  }

  function formatShortDate(iso) {
    const d = new Date(iso);
    const locale = state.lang === 'en' ? 'en-CA' : 'fr-CA';
    try {
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: '2-digit'
      }).format(d);
    } catch (_) {
      return iso.slice(0, 10);
    }
  }

  function generateUniqueCertId() {
    const existing = new Set(state.certificates.map((c) => c.id));
    existing.add('HC-2026-0418');
    const year = new Date().getFullYear();
    const prefix = `HC-${year < 2026 ? 2026 : year}-`;
    for (let tries = 0; tries < 50; tries++) {
      const rand = new Uint16Array(1);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(rand);
      } else {
        rand[0] = Math.floor(Math.random() * 10000);
      }
      const num = String(1000 + (rand[0] % 9000));
      const candidate = prefix + num;
      if (!existing.has(candidate)) return candidate;
    }
    return prefix + String(Date.now()).slice(-4);
  }

  // Real cryptographic SHA-256 via Web Crypto API (crypto.subtle.digest)
  async function computeSha256Hex(dataUrl) {
    const base64 = dataUrl.split(',')[1] || '';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes.buffer);
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    throw new Error('Web Crypto SHA-256 unavailable in non-secure context.');
  }

  // Compress captured photo on Canvas so localStorage remains fast & well within quota
  function processSelectedImage(file, maxDim, quality) {
    const targetDim = maxDim || 1080;
    const targetQuality = quality || 0.80;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('File read error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > targetDim || h > targetDim) {
            if (w >= h) {
              h = Math.round((h * targetDim) / w);
              w = targetDim;
            } else {
              w = Math.round((w * targetDim) / h);
              h = targetDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', targetQuality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function updateBottomNav() {
    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      const target = btn.getAttribute('data-nav');
      const isActive =
        (target === 'home' && (state.view === 'home' || state.view === 'certificate')) ||
        target === state.view;
      btn.classList.toggle('active', isActive);
    });
  }

  function navigate(view, certId, opts) {
    const options = opts || {};
    state.returnToCreate = Boolean(options.returnToCreate);
    state.view = view;
    if (certId !== undefined) state.selectedCertId = certId;
    window.scrollTo({ top: 0, behavior: 'instant' });
    render();
  }

  function openLightbox(src, caption) {
    const lb = document.getElementById('photo-lightbox');
    const img = document.getElementById('lightbox-img');
    const cap = document.getElementById('lightbox-caption');
    if (!lb || !img) return;
    img.src = src;
    img.alt = caption || '';
    if (cap) cap.textContent = caption || '';
    lb.hidden = false;
  }

  function closeLightbox() {
    const lb = document.getElementById('photo-lightbox');
    if (lb) lb.hidden = true;
  }

  function showConfirmDialog(message, confirmLabel, onConfirm) {
    const existing = document.getElementById('hc-confirm-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'hc-confirm-modal';
    overlay.className = 'confirm-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML = `
      <div class="confirm-sheet">
        <p class="confirm-message">${esc(message)}</p>
        <div class="confirm-actions">
          <button type="button" class="btn-secondary" id="hc-confirm-cancel">${esc(t('back'))}</button>
          <button type="button" class="btn-danger-solid" id="hc-confirm-ok">${esc(confirmLabel)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const dismiss = () => overlay.remove();
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) dismiss();
    });
    overlay.querySelector('#hc-confirm-cancel').addEventListener('click', dismiss);
    overlay.querySelector('#hc-confirm-ok').addEventListener('click', () => {
      dismiss();
      onConfirm();
    });
  }

  function getStageLabel(key) {
    if (key === 'start') return t('stage_start_label');
    if (key === 'progress') return t('stage_progress_label');
    if (key === 'finish') return t('stage_finish_label');
    return t('stage_extra_label');
  }

  // Normalize stage photos for both new (stagePhotos[]) and legacy (processPhotos[]) records
  function getCertStages(cert) {
    if (Array.isArray(cert.stagePhotos) && cert.stagePhotos.length > 0) {
      return cert.stagePhotos.map((item, idx) => ({
        key: item.key || 'extra',
        label: getStageLabel(item.key),
        src: item.src,
        caption: item.demoCaptionKey ? t(item.demoCaptionKey) : `${getStageLabel(item.key)} (${idx + 1})`
      }));
    }
    if (Array.isArray(cert.processPhotos) && cert.processPhotos.length > 0) {
      return cert.processPhotos.map((src, idx) => ({
        key: 'extra',
        label: `${t('wip_step_tag')} ${idx + 1}`,
        src,
        caption: `${t('wip_step_tag')} ${idx + 1}`
      }));
    }
    return [];
  }

  function requireShareConsent(cert) {
    if (cert.isDemo || state.privacyConsent) return true;
    showToast(t('toast_consent_required_share'));
    navigate('privacy');
    return false;
  }

  // ===================== VIEW 1: DASHBOARD =====================
  function renderHome(container) {
    const hasUserCerts = state.certificates.length > 0;
    const displayList = hasUserCerts ? state.certificates : [getDemoCertificate()];

    container.innerHTML = `
      <section class="hero-card">
        <div class="hero-kicker">
          <span class="kicker-dot" aria-hidden="true"></span>
          <span>${esc(t('hero_kicker'))}</span>
        </div>
        <h1 class="hero-title">${esc(t('hero_title'))}</h1>
        <p class="hero-subtitle">${esc(t('hero_subtitle'))}</p>
        <button type="button" class="btn-primary" id="hero-certify-btn">
          <span>${esc(t('btn_certify_new'))}</span>
        </button>
      </section>

      <section aria-label="${esc(hasUserCerts ? t('section_my_certs') : t('section_demo_certs'))}">
        <div class="section-head">
          <h2 class="section-title">${esc(hasUserCerts ? t('section_my_certs') : t('section_demo_certs'))}</h2>
          <span class="section-count">${displayList.length}</span>
        </div>

        ${!hasUserCerts ? `
          <div class="demo-banner">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="16" x2="12" y2="12"></line>
              <line x1="12" y1="8" x2="12.01" y2="8"></line>
            </svg>
            <span>${esc(t('demo_notice'))}</span>
          </div>
        ` : ''}

        <div class="cert-list">
          ${displayList.map((cert) => `
            <button type="button" class="cert-row-card" data-open-cert="${esc(cert.id)}">
              <img class="cert-thumb" src="${esc(cert.mainPhoto)}" alt="${esc(cert.title)}" />
              <div class="cert-row-body">
                <div class="cert-row-top">
                  <span class="cert-id-tag">${esc(cert.id)}</span>
                  ${cert.challengeCode ? `<span class="cert-id-tag" style="opacity:0.75;">#${esc(cert.challengeCode)}</span>` : ''}
                  ${cert.isDemo ? `<span class="demo-pill">${esc(t('demo_badge'))}</span>` : ''}
                </div>
                <h3 class="cert-row-title">${esc(cert.title)}</h3>
                <div class="cert-row-meta">
                  <span>${esc(t('cat_' + (cert.category || 'craft')))}</span>
                  <span>•</span>
                  <span>${esc(formatShortDate(cert.createdAt))}</span>
                </div>
              </div>
              <svg class="cert-row-arrow" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </button>
          `).join('')}
        </div>
      </section>
    `;

    container.querySelector('#hero-certify-btn').addEventListener('click', () => {
      state.draft = createEmptyDraft();
      navigate('create');
    });

    container.querySelectorAll('[data-open-cert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate('certificate', btn.getAttribute('data-open-cert'));
      });
    });
  }

  // ===================== VIEW 2: CREATE (3 STEPS) =====================
  function renderCreate(container) {
    const d = state.draft;

    const stepperHtml = `
      <div class="page-header">
        <button type="button" class="back-btn" id="create-back-home">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          <span>${esc(t('back'))}</span>
        </button>
        <span class="cert-id-tag">${d.step} / 3</span>
      </div>

      <div class="stepper" role="list">
        ${[1, 2, 3].map((s) => `
          <div class="step-pill ${d.step === s ? 'active' : d.step > s ? 'done' : ''}" role="listitem">
            <span class="step-num">0${s}</span>
            <span class="step-label">${esc(t('step_' + s + '_short'))}</span>
          </div>
        `).join('')}
      </div>
    `;

    let bodyHtml = '';

    if (d.step === 1) {
      const reqCount = countRequiredStages(d);
      const locked = hasAnyStagePhoto(d);
      const spacedCode = String(d.challengeCode || '0000').split('').join(' ');
      const canProceedStep1 = Boolean(d.mainPhoto && reqCount === 3);

      const stageCardsHtml = REQUIRED_STAGES.map((stageKey) => {
        const photo = d.stages[stageKey];
        const label = t(`stage_${stageKey}_label`);
        const hint = t(`stage_${stageKey}_hint`);

        if (photo) {
          return `
            <div class="stage-card filled">
              <button type="button" class="stage-trigger" data-capture-stage="${stageKey}" aria-label="${esc(label)} — ${esc(t('stage_retake_camera'))}">
                <img src="${esc(photo)}" alt="${esc(label)}" />
                <span class="stage-overlay-label">
                  <span>${esc(label)}</span>
                  <span class="stage-overlay-check">✓</span>
                </span>
              </button>
              <button type="button" class="wip-remove" data-remove-stage="${stageKey}" aria-label="Supprimer ${esc(label)}">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
          `;
        }
        return `
          <div class="stage-card">
            <button type="button" class="stage-trigger" data-capture-stage="${stageKey}">
              <span class="stage-badge-top">${esc(label)}</span>
              <span class="stage-cam-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                  <circle cx="12" cy="13" r="4"></circle>
                </svg>
              </span>
              <span class="stage-hint">${esc(hint)}</span>
            </button>
          </div>
        `;
      }).join('');

      const extraStageHtml = d.stages.extra ? `
        <div class="stage-extra-filled">
          <img src="${esc(d.stages.extra)}" alt="${esc(t('stage_extra_label'))}" />
          <div style="flex: 1; min-width: 0;">
            <div class="stage-badge-top">${esc(t('stage_extra_label'))}</div>
            <div class="stage-hint">${esc(t('stage_extra_hint'))}</div>
          </div>
          <button type="button" class="btn-ghost" data-capture-stage="extra" style="min-height:44px; padding:6px 10px;">${esc(t('stage_retake_camera'))}</button>
          <button type="button" class="btn-danger-ghost" data-remove-stage="extra" aria-label="Supprimer" style="min-height:44px; padding:6px 10px;">✕</button>
        </div>
      ` : `
        <button type="button" class="btn-ghost" data-capture-stage="extra" style="width:100%;">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
            <circle cx="12" cy="13" r="4"></circle>
          </svg>
          <span>${esc(t('stage_extra_add'))}</span>
        </button>
      `;

      bodyHtml = `
        <div class="panel-card">
          <h1 class="panel-title">${esc(t('step1_title'))}</h1>
          <p class="panel-desc">${esc(t('step1_desc'))}</p>

          <!-- 4-Digit Random Session Challenge Code -->
          <div class="challenge-banner" role="region" aria-label="${esc(t('challenge_kicker'))}">
            <div class="challenge-top">
              <span class="challenge-kicker">${esc(t('challenge_kicker'))}</span>
              ${locked
                ? `<span class="challenge-lock-pill">${esc(t('challenge_locked'))}</span>`
                : `<button type="button" class="challenge-regen-btn" id="btn-regen-code">${esc(t('challenge_regen'))}</button>`
              }
            </div>
            <div class="challenge-code-row">
              <span class="challenge-digits" id="challenge-code-value">${esc(spacedCode)}</span>
            </div>
            <p class="challenge-desc">${esc(t('challenge_desc'))}</p>
          </div>

          <!-- Mandatory 3 Process Stage Photos (Camera ONLY) -->
          <div class="stages-block">
            <div class="wip-header">
              <span class="wip-title">${esc(t('stages_title'))}</span>
              <span class="section-count">${esc(t('stage_done_count').replace('{count}', String(reqCount)))}</span>
            </div>
            <div class="camera-only-pill">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                <circle cx="12" cy="13" r="4"></circle>
              </svg>
              <span>${esc(t('stages_camera_only'))}</span>
            </div>

            <div class="stage-grid">${stageCardsHtml}</div>
            <div class="stage-extra-row">${extraStageHtml}</div>
          </div>

          <!-- Finished Work Photo (Camera OR Gallery allowed ONLY here) -->
          <div class="finished-section">
            <div class="wip-header">
              <span class="wip-title">${esc(t('finished_title'))}</span>
              <span class="field-req">${esc(t('required_tag'))}</span>
            </div>
            <p class="wip-sub">${esc(t('finished_sub'))}</p>

            <div class="capture-box ${d.mainPhoto ? 'has-image' : ''}">
              ${d.mainPhoto ? `
                <img class="capture-preview" src="${esc(d.mainPhoto)}" alt="Aperçu œuvre finie" />
              ` : `
                <div class="capture-empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                    <circle cx="8.5" cy="8.5" r="1.5"></circle>
                    <polyline points="21 15 16 10 5 21"></polyline>
                  </svg>
                </div>
                <span style="color: var(--ink-muted); font-size: 13.5px;">${esc(t('capture_placeholder'))}</span>
              `}
            </div>

            <!-- Camera-only input for process stages -->
            <input type="file" accept="image/*" capture="environment" id="input-stage-camera" class="sr-only-input" />
            <!-- Camera & Gallery inputs for finished work photo only -->
            <input type="file" accept="image/*" capture="environment" id="input-camera-main" class="sr-only-input" />
            <input type="file" accept="image/*" id="input-gallery-main" class="sr-only-input" />

            <div class="capture-actions" style="margin-bottom: 0;">
              <button type="button" class="btn-primary" id="btn-trigger-camera">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                  <circle cx="12" cy="13" r="4"></circle>
                </svg>
                <span>${esc(d.mainPhoto ? t('btn_retake_photo') : t('btn_take_photo'))}</span>
              </button>
              <button type="button" class="btn-secondary" id="btn-trigger-gallery">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <circle cx="8.5" cy="8.5" r="1.5"></circle>
                  <polyline points="21 15 16 10 5 21"></polyline>
                </svg>
                <span>${esc(t('btn_choose_gallery'))}</span>
              </button>
            </div>
          </div>
        </div>

        <button type="button" class="btn-primary" id="btn-step1-next" ${canProceedStep1 ? '' : 'aria-disabled="true" style="opacity:0.55;"'}>
          <span>${esc(t('btn_continue'))}</span>
        </button>
      `;
    } else if (d.step === 2) {
      bodyHtml = `
        <div class="panel-card">
          <h1 class="panel-title">${esc(t('step2_title'))}</h1>
          <p class="panel-desc">${esc(t('step2_desc'))}</p>

          <div class="field-group">
            <label class="field-label" for="f-artisan">
              <span>${esc(t('label_artisan'))}</span>
              <span class="field-req">${esc(t('required_tag'))}</span>
            </label>
            <input type="text" id="f-artisan" class="text-input" value="${esc(d.artisanName)}" placeholder="${esc(t('ph_artisan'))}" maxlength="80" />
          </div>

          <div class="field-group">
            <label class="field-label" for="f-title">
              <span>${esc(t('label_title'))}</span>
              <span class="field-req">${esc(t('required_tag'))}</span>
            </label>
            <input type="text" id="f-title" class="text-input" value="${esc(d.title)}" placeholder="${esc(t('ph_title'))}" maxlength="90" />
          </div>

          <div class="field-group">
            <span class="field-label"><span>${esc(t('label_category'))}</span></span>
            <div class="category-chips">
              ${CATEGORIES.map((cat) => `
                <button type="button" class="chip-btn ${d.category === cat ? 'selected' : ''}" data-cat="${cat}">
                  ${esc(t('cat_' + cat))}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="f-location">
              <span>${esc(t('label_location'))}</span>
            </label>
            <input type="text" id="f-location" class="text-input" value="${esc(d.location)}" placeholder="${esc(t('ph_location'))}" maxlength="60" />
          </div>

          <div class="field-group" style="margin-bottom: 0;">
            <label class="field-label" for="f-note">
              <span>${esc(t('label_note'))}</span>
            </label>
            <textarea id="f-note" class="text-area" placeholder="${esc(t('ph_note'))}" maxlength="320">${esc(d.note)}</textarea>
          </div>
        </div>

        <div class="step-nav-row">
          <button type="button" class="btn-secondary" id="btn-step2-prev">${esc(t('btn_previous'))}</button>
          <button type="button" class="btn-primary" id="btn-step2-next">${esc(t('btn_review_seal'))}</button>
        </div>
      `;
    } else {
      const stageTotal = countRequiredStages(d) + (d.stages.extra ? 1 : 0);
      const canSubmit = Boolean(d.declarationAccepted && d.consentAccepted && !state.isGenerating);

      bodyHtml = `
        <div class="panel-card">
          <h1 class="panel-title">${esc(t('step3_title'))}</h1>
          <p class="panel-desc">${esc(t('step3_desc'))}</p>

          <div class="seal-summary">
            <img src="${esc(d.mainPhoto)}" alt="${esc(d.title)}" />
            <div style="min-width: 0; flex: 1;">
              <div class="cert-cat-pill" style="margin-bottom: 3px;">${esc(t('cat_' + d.category))}</div>
              <div style="font-family: 'Playfair Display', Georgia, serif; font-size: 18px; font-weight: 600; margin-bottom: 2px;">${esc(d.title)}</div>
              <div style="font-size: 13px; color: var(--ink-muted);">${esc(d.artisanName)}${d.location ? ' • ' + esc(d.location) : ''}</div>
            </div>
          </div>

          <div class="summary-badges-row">
            <span class="summary-mini-pill">${esc(t('summary_stages_count').replace('{count}', String(stageTotal)))}</span>
            <span class="summary-mini-pill">${esc(t('summary_challenge').replace('{code}', d.challengeCode))}</span>
          </div>

          <!-- Mandatory Maker Declaration & Privacy Consent -->
          <div class="declaration-stack">
            <label class="check-card ${d.declarationAccepted ? 'checked' : ''}" for="chk-declaration">
              <input type="checkbox" id="chk-declaration" ${d.declarationAccepted ? 'checked' : ''} />
              <div class="check-card-body">
                <div class="check-card-title">${esc(t('decl_checkbox_text'))}</div>
                <div class="check-card-signer">${esc(t('decl_artisan_signer'))} ${esc(d.artisanName)}</div>
              </div>
            </label>

            <div class="check-card ${d.consentAccepted ? 'checked' : ''}">
              <input type="checkbox" id="chk-consent" ${d.consentAccepted ? 'checked' : ''} />
              <div class="check-card-body">
                <label for="chk-consent" style="cursor:pointer; display:block;">
                  <div class="check-card-meta">${esc(t('consent_checkbox_text'))}</div>
                </label>
                <button type="button" class="inline-link-btn" id="btn-open-privacy-inline">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                  </svg>
                  <span>${esc(t('consent_read_privacy'))}</span>
                </button>
              </div>
            </div>
          </div>

          <ul class="crypto-checklist" style="margin-bottom: 0;">
            ${['check_sha', 'check_id', 'check_time', 'check_offline'].map((k) => `
              <li>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
                <span>${esc(t(k))}</span>
              </li>
            `).join('')}
          </ul>
        </div>

        <div class="step-nav-row">
          <button type="button" class="btn-secondary" id="btn-step3-prev" ${state.isGenerating ? 'disabled' : ''}>${esc(t('btn_previous'))}</button>
          <button type="button" class="btn-primary" id="btn-generate-final" ${canSubmit ? '' : 'aria-disabled="true" style="opacity:0.55;"'}>
            <span>${esc(state.isGenerating ? t('generating_cert') : t('btn_generate_cert'))}</span>
          </button>
        </div>
      `;
    }

    container.innerHTML = stepperHtml + bodyHtml;

    container.querySelector('#create-back-home').addEventListener('click', () => {
      if (d.step > 1) {
        d.step -= 1;
        render();
      } else {
        navigate('home');
      }
    });

    if (d.step === 1) {
      const stageCamInput = container.querySelector('#input-stage-camera');
      const camMainInput = container.querySelector('#input-camera-main');
      const galMainInput = container.querySelector('#input-gallery-main');
      let activeStageKey = 'start';

      const regenBtn = container.querySelector('#btn-regen-code');
      if (regenBtn) {
        regenBtn.addEventListener('click', () => {
          if (!hasAnyStagePhoto(d)) {
            d.challengeCode = generateChallengeCode();
            render();
          }
        });
      }

      container.querySelectorAll('[data-capture-stage]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeStageKey = btn.getAttribute('data-capture-stage') || 'start';
          stageCamInput.value = '';
          stageCamInput.click();
        });
      });

      stageCamInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          // Compress stage photos cleanly to 800px so 3-4 stage photos + main photo fit comfortably in localStorage
          d.stages[activeStageKey] = await processSelectedImage(file, 800, 0.75);
          render();
        } catch (_) {}
      });

      container.querySelectorAll('[data-remove-stage]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const key = btn.getAttribute('data-remove-stage');
          if (key && Object.prototype.hasOwnProperty.call(d.stages, key)) {
            d.stages[key] = null;
            render();
          }
        });
      });

      container.querySelector('#btn-trigger-camera').addEventListener('click', () => {
        camMainInput.value = '';
        camMainInput.click();
      });
      container.querySelector('#btn-trigger-gallery').addEventListener('click', () => {
        galMainInput.value = '';
        galMainInput.click();
      });

      const handleMainFile = async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          d.mainPhoto = await processSelectedImage(file, 1080, 0.80);
          render();
        } catch (_) {}
      };
      camMainInput.addEventListener('change', handleMainFile);
      galMainInput.addEventListener('change', handleMainFile);

      container.querySelector('#btn-step1-next').addEventListener('click', () => {
        if (countRequiredStages(d) < 3) {
          showToast(t('err_missing_stages'));
          return;
        }
        if (!d.mainPhoto) {
          showToast(t('err_missing_photo'));
          return;
        }
        d.step = 2;
        render();
      });
    } else if (d.step === 2) {
      const fArtisan = container.querySelector('#f-artisan');
      const fTitle = container.querySelector('#f-title');
      const fLocation = container.querySelector('#f-location');
      const fNote = container.querySelector('#f-note');

      const syncDraftFields = () => {
        d.artisanName = fArtisan.value.trim();
        d.title = fTitle.value.trim();
        d.location = fLocation.value.trim();
        d.note = fNote.value.trim();
      };

      container.querySelectorAll('[data-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          syncDraftFields();
          d.category = btn.getAttribute('data-cat');
          render();
        });
      });

      container.querySelector('#btn-step2-prev').addEventListener('click', () => {
        syncDraftFields();
        d.step = 1;
        render();
      });

      container.querySelector('#btn-step2-next').addEventListener('click', () => {
        syncDraftFields();
        if (!d.artisanName || !d.title) {
          showToast(t('err_missing_fields'));
          return;
        }
        if (state.privacyConsent && !d.consentAccepted) {
          d.consentAccepted = true;
        }
        d.step = 3;
        render();
      });
    } else {
      container.querySelector('#btn-step3-prev').addEventListener('click', () => {
        d.step = 2;
        render();
      });

      container.querySelector('#chk-declaration').addEventListener('change', (e) => {
        d.declarationAccepted = Boolean(e.target.checked);
        render();
      });

      container.querySelector('#chk-consent').addEventListener('change', (e) => {
        d.consentAccepted = Boolean(e.target.checked);
        render();
      });

      container.querySelector('#btn-open-privacy-inline').addEventListener('click', () => {
        navigate('privacy', undefined, { returnToCreate: true });
      });

      container.querySelector('#btn-generate-final').addEventListener('click', async () => {
        if (state.isGenerating) return;
        if (!d.declarationAccepted) {
          showToast(t('err_missing_declaration'));
          return;
        }
        if (!d.consentAccepted) {
          showToast(t('err_missing_consent'));
          return;
        }

        state.isGenerating = true;
        render();
        try {
          const sha256 = await computeSha256Hex(d.mainPhoto);
          const stagePhotos = REQUIRED_STAGES.map((k) => ({ key: k, src: d.stages[k] }));
          if (d.stages.extra) {
            stagePhotos.push({ key: 'extra', src: d.stages.extra });
          }

          const nowIso = new Date().toISOString();
          const newCert = {
            id: generateUniqueCertId(),
            isDemo: false,
            artisanName: d.artisanName,
            title: d.title,
            category: d.category,
            location: d.location,
            note: d.note,
            challengeCode: d.challengeCode,
            declarationAccepted: true,
            declarationText: t('decl_checkbox_text'),
            privacyConsentAccepted: true,
            mainPhoto: d.mainPhoto,
            stagePhotos,
            sha256,
            createdAt: nowIso
          };

          state.certificates.unshift(newCert);
          const saved = saveCertificates();
          state.isGenerating = false;
          if (!saved) {
            state.certificates.shift();
            render();
            return;
          }

          state.privacyConsent = true;
          state.privacyConsentAt = nowIso;
          savePrefs();

          state.draft = createEmptyDraft();
          showToast(t('toast_cert_created'));
          navigate('certificate', newCert.id);
        } catch (_) {
          state.isGenerating = false;
          render();
        }
      });
    }
  }

  // ===================== VIEW 3: CRAFT DOSSIER VIEW =====================
  function renderCertificate(container) {
    let cert = state.certificates.find((c) => c.id === state.selectedCertId);
    if (!cert) cert = getDemoCertificate();

    const formattedDate = formatDateTime(cert.createdAt);
    const hashShort = `${cert.sha256.slice(0, 14)}…${cert.sha256.slice(-10)}`;
    const stages = getCertStages(cert);
    const thumbGridClass = stages.length >= 3 ? 'cert-wip-thumbs three-col' : 'cert-wip-thumbs';

    container.innerHTML = `
      <div class="page-header">
        <button type="button" class="back-btn" id="cert-back-btn">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          <span>${esc(t('back'))}</span>
        </button>
        <span class="section-title">${esc(t('cert_public_heading'))}</span>
      </div>

      <article class="certificate-sheet">
        <div class="cert-top-ribbon">
          <div class="seal-hero-wrap">
            ${window.HumanCoreSeal.createSealSvg({ animated: true, lang: state.lang })}
          </div>
          <div class="verified-badge">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            <span>${esc(t('verified_pill'))}</span>
          </div>
        </div>

        <div class="cert-media-wrap">
          <button type="button" class="cert-main-photo-btn" id="open-main-photo" aria-label="${esc(cert.title)}">
            <img class="cert-main-photo" src="${esc(cert.mainPhoto)}" alt="${esc(cert.title)}" />
          </button>

          ${stages.length > 0 ? `
            <div class="cert-wip-strip">
              <div class="cert-wip-label">${esc(t('wip_gallery_title'))} (${stages.length})</div>
              <div class="${thumbGridClass}">
                ${stages.map((st, i) => `
                  <button type="button" class="cert-wip-btn" data-wip-open="${i}">
                    <img src="${esc(st.src)}" alt="${esc(st.label)}" />
                    <span class="cert-wip-tag">${esc(st.label)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <div class="cert-details">
          <div class="cert-category-line">
            <span class="cert-cat-pill">${esc(t('cat_' + (cert.category || 'craft')))}</span>
            ${cert.isDemo ? `<span class="demo-pill">${esc(t('demo_badge'))}</span>` : ''}
          </div>
          <h1 class="cert-title-display">${esc(cert.title)}</h1>
          <div class="cert-artisan-line">${esc(cert.artisanName)}</div>

          ${cert.note ? `<blockquote class="cert-note-quote">${esc(cert.note)}</blockquote>` : ''}

          <!-- Recorded Artisan Self-Declaration -->
          <div class="decl-signed-box">
            <div class="decl-signed-label">${esc(t('decl_card_title'))}</div>
            <p class="decl-signed-quote">${esc(t('decl_card_quote'))}</p>
            <div class="decl-signed-author">— ${esc(cert.artisanName)}</div>
          </div>

          <div class="cert-meta-grid">
            <div class="meta-cell">
              <div class="meta-key">${esc(t('meta_cert_id'))}</div>
              <div class="meta-val mono">${esc(cert.id)}</div>
            </div>
            <div class="meta-cell">
              <div class="meta-key">${esc(t('meta_challenge'))}</div>
              <div class="meta-val mono">${esc(cert.challengeCode ? '#' + cert.challengeCode : '—')}</div>
            </div>
            <div class="meta-cell">
              <div class="meta-key">${esc(t('meta_location'))}</div>
              <div class="meta-val">${esc(cert.location || '—')}</div>
            </div>
            <div class="meta-cell">
              <div class="meta-key">${esc(t('meta_date'))}</div>
              <div class="meta-val mono" style="color: var(--ink); font-size: 11.5px;">${esc(formattedDate)}</div>
            </div>
            <div class="meta-cell full">
              <div class="meta-key">${esc(t('meta_hash'))}</div>
              <div class="hash-row">
                <span class="hash-val" title="${esc(cert.sha256)}">${esc(hashShort)}</span>
                <button type="button" class="copy-mini-btn" id="btn-copy-hash">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                  </svg>
                  <span>${esc(t('btn_copy_hash'))}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Honest Pilot Status Notice (Replaces QR Code & non-existent verify URL) -->
          <div class="pilot-status-box">
            <div class="pilot-status-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
            </div>
            <div style="min-width: 0; flex: 1;">
              <h2 class="pilot-status-title">${esc(t('pilot_verify_title'))}</h2>
              <p class="pilot-status-text">${esc(t('pilot_verify_notice'))}</p>
            </div>
          </div>
        </div>
      </article>

      <div class="export-stack">
        <button type="button" class="btn-primary" id="btn-dl-badge">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="7 10 12 15 17 10"></polyline>
            <line x1="12" y1="15" x2="12" y2="3"></line>
          </svg>
          <span>${esc(t('btn_dl_badge'))}</span>
        </button>

        <button type="button" class="btn-secondary" id="btn-dl-card">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <polyline points="21 15 16 10 5 21"></polyline>
          </svg>
          <span>${esc(t('btn_dl_card'))}</span>
        </button>

        <button type="button" class="btn-secondary" id="btn-copy-proof">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <span>${esc(t('btn_copy_proof'))}</span>
        </button>

        ${!cert.isDemo ? `
          <div style="display: flex; justify-content: center; margin-top: 6px;">
            <button type="button" class="btn-danger-ghost" id="btn-delete-cert">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                <path d="M10 11v6M14 11v6"></path>
              </svg>
              <span>${esc(t('btn_delete_cert'))}</span>
            </button>
          </div>
        ` : ''}
      </div>
    `;

    container.querySelector('#cert-back-btn').addEventListener('click', () => navigate('home'));
    container.querySelector('#open-main-photo').addEventListener('click', () => {
      openLightbox(cert.mainPhoto, `${cert.title} — ${cert.artisanName}`);
    });

    container.querySelectorAll('[data-wip-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-wip-open'));
        const st = stages[i];
        if (st) openLightbox(st.src, st.caption);
      });
    });

    container.querySelector('#btn-copy-hash').addEventListener('click', () => {
      copyToClipboard(cert.sha256, t('toast_hash_copied'));
    });

    container.querySelector('#btn-copy-proof').addEventListener('click', () => {
      if (!requireShareConsent(cert)) return;
      const text = t('proof_template')
        .replace(/\{title\}/g, cert.title)
        .replace(/\{artisan\}/g, cert.artisanName)
        .replace(/\{challengeCode\}/g, cert.challengeCode || '—')
        .replace(/\{id\}/g, cert.id)
        .replace(/\{hashShort\}/g, hashShort);
      copyToClipboard(text, t('toast_proof_copied'));
    });

    container.querySelector('#btn-dl-badge').addEventListener('click', async () => {
      if (!requireShareConsent(cert)) return;
      showToast(t('badge_exporting'));
      try {
        await window.HumanCoreExport.downloadBadgePng(cert, state.lang);
        showToast(t('toast_badge_saved'));
      } catch (_) {}
    });

    container.querySelector('#btn-dl-card').addEventListener('click', async () => {
      if (!requireShareConsent(cert)) return;
      showToast(t('card_exporting'));
      try {
        await window.HumanCoreExport.downloadCardPng(cert, state.lang, state.theme, formattedDate);
        showToast(t('toast_card_saved'));
      } catch (_) {}
    });

    const delBtn = container.querySelector('#btn-delete-cert');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        showConfirmDialog(t('confirm_delete'), t('btn_delete_cert'), () => {
          state.certificates = state.certificates.filter((c) => c.id !== cert.id);
          saveCertificates();
          showToast(t('toast_cert_deleted'));
          navigate('home');
        });
      });
    }
  }

  // ===================== VIEW 4: PRIVACY SCREEN =====================
  function renderPrivacy(container) {
    const count = state.certificates.length;
    const consentStatusLabel = state.privacyConsent
      ? t('privacy_consent_status_on')
      : t('privacy_consent_status_off');

    container.innerHTML = `
      ${state.returnToCreate ? `
        <div class="page-header">
          <button type="button" class="back-btn" id="privacy-back-create">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
            <span>${esc(t('back'))}</span>
          </button>
          <span class="section-title">${esc(t('nav_privacy'))}</span>
        </div>
      ` : ''}

      <section class="about-hero">
        <div class="capture-empty-icon" style="margin: 0 auto 14px;" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          </svg>
        </div>
        <h1 class="panel-title" style="font-size: 24px; margin-bottom: 10px;">${esc(t('privacy_title'))}</h1>
        <p class="hero-subtitle" style="margin: 0;">${esc(t('privacy_subtitle'))}</p>
      </section>

      <section class="pillar-list" aria-label="${esc(t('privacy_title'))}">
        ${[1, 2, 3, 4].map((n) => `
          <div class="pillar-card">
            <div class="pillar-num">0${n}</div>
            <div>
              <h2 class="pillar-title">${esc(t('privacy_card' + n + '_title'))}</h2>
              <p class="pillar-body">${esc(t('privacy_card' + n + '_body'))}</p>
            </div>
          </div>
        `).join('')}
      </section>

      <section class="privacy-consent-card">
        <div class="privacy-consent-head">
          <h2 class="pillar-title" style="margin:0;">${esc(t('privacy_consent_box_title'))}</h2>
          <span class="privacy-status-pill ${state.privacyConsent ? 'on' : 'off'}">${esc(consentStatusLabel)}</span>
        </div>
        <label class="check-card ${state.privacyConsent ? 'checked' : ''}" for="chk-privacy-global" style="margin-bottom: 0;">
          <input type="checkbox" id="chk-privacy-global" ${state.privacyConsent ? 'checked' : ''} />
          <div class="check-card-body">
            <div class="check-card-meta">${esc(t('privacy_consent_toggle'))}</div>
          </div>
        </label>
      </section>

      <section class="privacy-danger-card">
        <p class="privacy-storage-line">${esc(t('privacy_storage_summary').replace('{count}', String(count)))}</p>
        <button type="button" class="btn-danger-ghost" id="btn-clear-all-data" style="width: 100%; min-height: 48px;">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
            <path d="M10 11v6M14 11v6"></path>
          </svg>
          <span>${esc(t('btn_delete_all_data'))}</span>
        </button>
      </section>
    `;

    const backCreateBtn = container.querySelector('#privacy-back-create');
    if (backCreateBtn) {
      backCreateBtn.addEventListener('click', () => navigate('create'));
    }

    container.querySelector('#chk-privacy-global').addEventListener('change', (e) => {
      state.privacyConsent = Boolean(e.target.checked);
      state.privacyConsentAt = state.privacyConsent ? new Date().toISOString() : null;
      state.draft.consentAccepted = state.privacyConsent;
      savePrefs();
      showToast(t('toast_consent_saved'));
      render();
    });

    container.querySelector('#btn-clear-all-data').addEventListener('click', () => {
      showConfirmDialog(t('confirm_delete_all'), t('btn_delete_all_data'), () => {
        state.certificates = [];
        state.privacyConsent = false;
        state.privacyConsentAt = null;
        state.draft = createEmptyDraft();
        try {
          localStorage.removeItem(STORAGE_CERTS_KEY);
        } catch (_) {}
        savePrefs();
        showToast(t('toast_all_data_deleted'));
        render();
      });
    });
  }

  // ===================== VIEW 5: ABOUT / COHORT =====================
  function renderAbout(container) {
    container.innerHTML = `
      <section class="about-hero">
        <div class="about-seal-slot">
          ${window.HumanCoreSeal.createSealSvg({ animated: false, lang: state.lang })}
        </div>
        <h1 class="panel-title" style="font-size: 26px; margin-bottom: 10px;">${esc(t('about_title'))}</h1>
        <p class="hero-subtitle" style="margin: 0;">${esc(t('about_subtitle'))}</p>
      </section>

      <section class="pillar-list" aria-label="Mission HumanCore">
        ${[1, 2, 3].map((n) => `
          <div class="pillar-card">
            <div class="pillar-num">0${n}</div>
            <div>
              <h2 class="pillar-title">${esc(t('pillar' + n + '_title'))}</h2>
              <p class="pillar-body">${esc(t('pillar' + n + '_body'))}</p>
            </div>
          </div>
        `).join('')}
      </section>

      <section class="contact-card">
        <h2 class="panel-title" style="font-size: 20px; margin-bottom: 8px;">${esc(t('contact_title'))}</h2>
        <p class="panel-desc" style="margin-bottom: 14px;">${esc(t('contact_desc'))}</p>
        <p class="contact-email">${CONTACT_EMAIL}</p>
        <div class="contact-actions">
          <a class="btn-primary" style="text-decoration: none;" href="mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('HumanCore — Cohorte Fondatrice')}">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
              <polyline points="22,6 12,13 2,6"></polyline>
            </svg>
            <span>${esc(t('btn_contact_email'))}</span>
          </a>
          <button type="button" class="btn-secondary" id="btn-copy-email">
            <span>${esc(t('btn_copy_email'))}</span>
          </button>
        </div>
      </section>
    `;

    container.querySelector('#btn-copy-email').addEventListener('click', () => {
      copyToClipboard(CONTACT_EMAIL, t('toast_email_copied'));
    });
  }

  function render() {
    applyThemeAndLang();
    updateBottomNav();
    const main = document.getElementById('main-view');
    if (!main) return;
    if (state.view === 'create') renderCreate(main);
    else if (state.view === 'certificate') renderCertificate(main);
    else if (state.view === 'privacy') renderPrivacy(main);
    else if (state.view === 'about') renderAbout(main);
    else renderHome(main);
  }

  // Android Hardware Back integration
  window.HumanCoreHandleBack = function () {
    const confirmModal = document.getElementById('hc-confirm-modal');
    if (confirmModal) {
      confirmModal.remove();
      return true;
    }
    const lb = document.getElementById('photo-lightbox');
    if (lb && !lb.hidden) {
      closeLightbox();
      return true;
    }
    if (state.view === 'privacy' && state.returnToCreate) {
      navigate('create');
      return true;
    }
    if (state.view === 'create') {
      if (state.draft.step > 1) {
        state.draft.step -= 1;
        render();
        return true;
      }
      navigate('home');
      return true;
    }
    if (state.view === 'certificate' || state.view === 'privacy' || state.view === 'about') {
      navigate('home');
      return true;
    }
    return false;
  };

  function init() {
    loadPrefs();
    loadCertificates();
    state.draft = createEmptyDraft();

    const headerSealSlot = document.getElementById('header-seal-slot');
    if (headerSealSlot) {
      headerSealSlot.innerHTML = window.HumanCoreSeal.createSealSvg({ compact: true });
    }

    document.getElementById('brand-home-btn').addEventListener('click', () => navigate('home'));

    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      savePrefs();
      render();
    });

    document.getElementById('lang-toggle-btn').addEventListener('click', () => {
      state.lang = state.lang === 'fr' ? 'en' : 'fr';
      savePrefs();
      render();
    });

    document.getElementById('nav-home').addEventListener('click', () => navigate('home'));
    document.getElementById('nav-create').addEventListener('click', () => {
      if (state.view !== 'create') {
        navigate('create');
      }
    });
    document.getElementById('nav-privacy').addEventListener('click', () => navigate('privacy'));
    document.getElementById('nav-about').addEventListener('click', () => navigate('about'));

    document.getElementById('lightbox-close-btn').addEventListener('click', closeLightbox);
    document.getElementById('photo-lightbox').addEventListener('click', (e) => {
      if (e.target.id === 'photo-lightbox') closeLightbox();
    });

    // Register Service Worker for installable PWA (works on Netlify HTTPS / localhost)
    if ('serviceWorker' in navigator && location.hostname !== 'appassets.androidplatform.net') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    render();
  }

  document.readyState === 'loading'
    ? document.addEventListener('DOMContentLoaded', init)
    : init();
})();
