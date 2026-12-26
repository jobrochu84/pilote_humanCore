/**
 * HumanCore Octagonal SVG Seal & High-Resolution PNG Export Engine
 * Renders:
 *  1) Crisp geometric octagonal SVG seal ("HUMANCORE • FABRICATION DOCUMENTÉE")
 *  2) Visual PNG (800x800 transparent exterior — "Fabrication documentée — Pilote HumanCore")
 *  3) Craft Dossier Card PNG (1080x1080 square card with photo, seal, challenge code, declaration, SHA-256, and honest pilot notice — NO QR/verify link)
 */
(function (global) {
  'use strict';

  function octagonPoints(cx, cy, radius) {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const angle = ((i * 45 + 22.5) * Math.PI) / 180;
      pts.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    }
    return pts;
  }

  function pointsToAttr(pts) {
    return pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
  }

  let sealUidCounter = 0;

  function getHallmarkRingText(lang) {
    return lang === 'en'
      ? 'HUMANCORE • DOCUMENTED CRAFT • '
      : 'HUMANCORE • FABRICATION • PILOTE • ';
  }

  function createSealSvg(options) {
    const opts = options || {};
    const compact = !!opts.compact;
    const animated = !!opts.animated;
    const lang = opts.lang || 'fr';
    const uid = `hc_seal_${++sealUidCounter}`;

    const outerPts = pointsToAttr(octagonPoints(100, 100, 92));
    const innerPts = pointsToAttr(octagonPoints(100, 100, 81));
    const corePts = pointsToAttr(octagonPoints(100, 100, 44));

    if (compact) {
      return `
        <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}_g" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#E4C678"/>
              <stop offset="50%" stop-color="#C9A24D"/>
              <stop offset="100%" stop-color="#9A762A"/>
            </linearGradient>
          </defs>
          <polygon points="${outerPts}" fill="#0F1115" stroke="url(#${uid}_g)" stroke-width="8"/>
          <polygon points="${innerPts}" fill="none" stroke="url(#${uid}_g)" stroke-width="2.5" opacity="0.65"/>
          <path d="M74 62v76M126 62v76M74 100h52" stroke="url(#${uid}_g)" stroke-width="11" stroke-linecap="square"/>
        </svg>
      `;
    }

    const spinClass = animated ? 'seal-ring-spin' : '';
    const ringText = getHallmarkRingText(lang);
    const ariaLabel = lang === 'en'
      ? 'HumanCore — Documented Craft Pilot'
      : 'HumanCore — Fabrication documentée Pilote';

    return `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${ariaLabel}">
        <defs>
          <linearGradient id="${uid}_gold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#E8CB7F"/>
            <stop offset="48%" stop-color="#C9A24D"/>
            <stop offset="100%" stop-color="#9E792C"/>
          </linearGradient>
          <path id="${uid}_ring" d="M 100, 100 m -61, 0 a 61,61 0 1,1 122,0 a 61,61 0 1,1 -122,0"/>
        </defs>
        <polygon points="${outerPts}" fill="#0F1115" stroke="url(#${uid}_gold)" stroke-width="4.5"/>
        <polygon points="${innerPts}" fill="none" stroke="url(#${uid}_gold)" stroke-width="1.5" opacity="0.72"/>
        <g class="${spinClass}">
          <text fill="url(#${uid}_gold)" font-family="'JetBrains Mono', monospace" font-size="9.4" font-weight="600" letter-spacing="1.85">
            <textPath href="#${uid}_ring" startOffset="0%">${ringText}</textPath>
          </text>
        </g>
        <polygon points="${corePts}" fill="#141820" stroke="url(#${uid}_gold)" stroke-width="1.8" opacity="0.9"/>
        <path d="M84 78v44M116 78v44M84 100h32" stroke="url(#${uid}_gold)" stroke-width="5.2" stroke-linecap="square"/>
        <circle cx="100" cy="40" r="2.2" fill="#10B981"/>
      </svg>
    `;
  }

  function drawOctagonPath(ctx, cx, cy, radius) {
    const pts = octagonPoints(cx, cy, radius);
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    });
    ctx.closePath();
  }

  function drawCircularText(ctx, text, cx, cy, radius, font, color) {
    ctx.save();
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = text.split('');
    const step = (Math.PI * 2) / chars.length;
    const startAngle = -Math.PI / 2;
    for (let i = 0; i < chars.length; i++) {
      const a = startAngle + i * step;
      ctx.save();
      ctx.translate(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawHumanCoreSealCanvas(ctx, cx, cy, radius, certId, lang) {
    const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    grad.addColorStop(0, '#E8CB7F');
    grad.addColorStop(0.5, '#C9A24D');
    grad.addColorStop(1, '#9E792C');

    // Outer dark octagon
    ctx.save();
    drawOctagonPath(ctx, cx, cy, radius);
    ctx.fillStyle = '#0F1115';
    ctx.fill();
    ctx.lineWidth = Math.max(3, radius * 0.048);
    ctx.strokeStyle = grad;
    ctx.stroke();

    // Inner engraved octagon
    drawOctagonPath(ctx, cx, cy, radius * 0.88);
    ctx.lineWidth = Math.max(1.5, radius * 0.014);
    ctx.strokeStyle = 'rgba(201, 162, 77, 0.72)';
    ctx.stroke();

    // Circular hallmark text
    const fontSize = Math.round(radius * 0.105);
    drawCircularText(
      ctx,
      getHallmarkRingText(lang),
      cx,
      cy,
      radius * 0.67,
      `600 ${fontSize}px "JetBrains Mono", monospace`,
      '#DFBE73'
    );

    // Inner core octagon
    drawOctagonPath(ctx, cx, cy, radius * 0.48);
    ctx.fillStyle = '#151922';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, radius * 0.018);
    ctx.strokeStyle = grad;
    ctx.stroke();

    // Monogram H
    const hHalf = radius * 0.17;
    const hY = certId ? cy - radius * 0.05 : cy;
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(3.5, radius * 0.055);
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(cx - hHalf, hY - hHalf * 1.15);
    ctx.lineTo(cx - hHalf, hY + hHalf * 1.15);
    ctx.moveTo(cx + hHalf, hY - hHalf * 1.15);
    ctx.lineTo(cx + hHalf, hY + hHalf * 1.15);
    ctx.moveTo(cx - hHalf, hY);
    ctx.lineTo(cx + hHalf, hY);
    ctx.stroke();

    // Emerald dot
    ctx.beginPath();
    ctx.arc(cx, cy - radius * 0.36, Math.max(3, radius * 0.03), 0, Math.PI * 2);
    ctx.fillStyle = '#10B981';
    ctx.fill();

    if (certId) {
      ctx.font = `600 ${Math.round(radius * 0.095)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#F5F3EE';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(certId, cx, cy + radius * 0.25);
    }
    ctx.restore();
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (/^https?:\/\//i.test(src) && !src.startsWith(global.location.origin)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = src;
    });
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawCoverImage(ctx, img, x, y, w, h) {
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (imgRatio > boxRatio) {
      sw = img.height * boxRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / boxRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  function wrapText(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = words[i];
        if (lines.length === maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…';
    }
    return lines;
  }

  function deliverPng(dataUrl, filename) {
    if (global.HumanCoreNative && typeof global.HumanCoreNative.savePng === 'function') {
      global.HumanCoreNative.savePng(filename, dataUrl);
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function downloadBadgePng(cert, lang) {
    const size = 800;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    drawHumanCoreSealCanvas(ctx, size / 2, size / 2 - 48, 304, null, lang);

    // Bottom floating plate with honest pilot label + dossier ID
    const plateW = 620;
    const plateH = 122;
    const plateX = (size - plateW) / 2;
    const plateY = size - 144;
    ctx.save();
    drawRoundedRect(ctx, plateX, plateY, plateW, plateH, 24);
    ctx.fillStyle = '#0F1115';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#C9A24D';
    ctx.stroke();

    const statusLabel = lang === 'en'
      ? 'DOCUMENTED CRAFT — HUMANCORE PILOT'
      : 'FABRICATION DOCUMENTÉE — PILOTE HUMANCORE';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#10B981';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`●  ${statusLabel}`, size / 2, plateY + 40);

    const idSub = cert.challengeCode
      ? `${cert.id}   •   #${cert.challengeCode}`
      : cert.id;
    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F5F3EE';
    ctx.fillText(idSub, size / 2, plateY + 84);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    deliverPng(dataUrl, `HumanCore-Pilote-${cert.id}.png`);
  }

  async function downloadCardPng(cert, lang, theme, formattedDate) {
    const W = 1080;
    const H = 1080;
    const isLight = theme === 'light';
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const bg = isLight ? '#FAF9F6' : '#0F1115';
    const surface = isLight ? '#FFFFFF' : '#171B22';
    const surfaceSubtle = isLight ? '#F2EFE9' : '#14171D';
    const ink = isLight ? '#15171C' : '#F5F3EE';
    const muted = isLight ? '#5E6370' : '#9AA0AE';
    const gold = isLight ? '#A98332' : '#C9A24D';
    const emerald = isLight ? '#059669' : '#10B981';

    // Background
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Outer luxury frame
    drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 36);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isLight ? 'rgba(169, 131, 50, 0.35)' : 'rgba(201, 162, 77, 0.32)';
    ctx.stroke();

    // Header row: Seal on left, Wordmark & Pilot Pill
    drawHumanCoreSealCanvas(ctx, 134, 126, 62, null, lang);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '600 36px "Playfair Display", Georgia, serif';
    ctx.fillStyle = ink;
    ctx.fillText('HumanCore', 216, 104);

    // Documented Craft Pilot pill
    const pillLabel = lang === 'en'
      ? 'Documented Craft — HumanCore Pilot'
      : 'Fabrication documentée — Pilote HumanCore';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    const pillTextW = ctx.measureText(pillLabel).width;
    const pillW = pillTextW + 48;
    drawRoundedRect(ctx, 216, 132, pillW, 38, 19);
    ctx.fillStyle = isLight ? 'rgba(5, 150, 105, 0.12)' : 'rgba(16, 185, 129, 0.16)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = emerald;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(236, 151, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = emerald;
    ctx.fill();

    ctx.fillStyle = emerald;
    ctx.fillText(pillLabel, 250, 152);

    // Dossier ID & date top right
    ctx.textAlign = 'right';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillStyle = gold;
    ctx.fillText(cert.id, W - 70, 108);
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillStyle = muted;
    ctx.fillText(formattedDate, W - 70, 140);

    // Main Creation Photo
    const photoX = 72;
    const photoY = 204;
    const photoW = W - 144;
    const photoH = 420;
    ctx.save();
    drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 24);
    ctx.clip();
    try {
      const img = await loadImage(cert.mainPhoto);
      drawCoverImage(ctx, img, photoX, photoY, photoW, photoH);
    } catch (_) {
      ctx.fillStyle = '#1E232D';
      ctx.fillRect(photoX, photoY, photoW, photoH);
    }
    ctx.restore();

    drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 24);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isLight ? 'rgba(21,23,28,0.12)' : 'rgba(255,255,255,0.12)';
    ctx.stroke();

    // Creation details & challenge code badge (NO QR CODE)
    const contentW = W - 144;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.font = '600 40px "Playfair Display", Georgia, serif';
    ctx.fillStyle = ink;
    const titleLines = wrapText(ctx, cert.title, contentW - 220, 2);
    let cursorY = 650;
    titleLines.forEach((line) => {
      ctx.fillText(line, photoX, cursorY);
      cursorY += 46;
    });

    // Challenge Code box top-right of metadata band
    if (cert.challengeCode) {
      const boxW = 196;
      const boxH = 84;
      const boxX = W - 72 - boxW;
      const boxY = 650;
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16);
      ctx.fillStyle = surfaceSubtle;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = gold;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillStyle = muted;
      ctx.fillText(lang === 'en' ? 'CHALLENGE CODE' : 'CODE DÉFI', boxX + boxW / 2, boxY + 24);

      ctx.font = '700 30px "JetBrains Mono", monospace';
      ctx.fillStyle = gold;
      ctx.fillText(String(cert.challengeCode).split('').join(' '), boxX + boxW / 2, boxY + 56);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = gold;
    const artisanLine = cert.location ? `${cert.artisanName}  •  ${cert.location}` : cert.artisanName;
    ctx.fillText(wrapText(ctx, artisanLine, contentW - 220, 1)[0] || '', photoX, cursorY + 4);
    cursorY += 40;

    // Signed maker declaration line
    const declLine = lang === 'en'
      ? `"I declare that I made this work myself." — ${cert.artisanName}`
      : `« Je déclare avoir fabriqué cette œuvre moi-même. » — ${cert.artisanName}`;
    ctx.font = '500 19px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = ink;
    const declWrapped = wrapText(ctx, declLine, contentW, 1);
    ctx.fillText(declWrapped[0] || '', photoX, cursorY + 8);
    cursorY += 38;

    // SHA-256 + stage count line
    const stageCount = Array.isArray(cert.stagePhotos)
      ? cert.stagePhotos.length
      : (Array.isArray(cert.processPhotos) ? cert.processPhotos.length : 0);
    const stageTag = lang === 'en' ? `${stageCount} camera stage photos` : `${stageCount} étapes caméra`;
    const hashShort = `${cert.sha256.slice(0, 14)}…${cert.sha256.slice(-10)}`;
    ctx.font = '500 17px "JetBrains Mono", monospace';
    ctx.fillStyle = muted;
    ctx.fillText(`SHA-256 ${hashShort}   •   ${stageTag}`, photoX, cursorY + 6);

    // Honest Pilot Verification Notice Box (replaces QR code & verify URL)
    const noticeY = 890;
    const noticeH = 64;
    drawRoundedRect(ctx, photoX, noticeY, contentW, noticeH, 16);
    ctx.fillStyle = surfaceSubtle;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isLight ? 'rgba(169, 131, 50, 0.35)' : 'rgba(201, 162, 77, 0.32)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 19px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = gold;
    const pilotNotice = lang === 'en'
      ? 'Public verification coming soon — pilot in progress'
      : 'Vérification publique bientôt disponible — pilote en cours';
    ctx.fillText(pilotNotice, W / 2, noticeY + noticeH / 2);

    // Footer rule & Founding Cohort notice (KEPT)
    ctx.strokeStyle = isLight ? 'rgba(21,23,28,0.1)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(72, 978);
    ctx.lineTo(W - 72, 978);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 17px "JetBrains Mono", monospace';
    ctx.fillStyle = muted;
    const footer = lang === 'en'
      ? 'HUMANCORE  •  PRIVATE BETA — FOUNDING COHORT'
      : 'HUMANCORE  •  BÊTA PRIVÉE — COHORTE FONDATRICE';
    ctx.fillText(footer, W / 2, 1014);

    const dataUrl = canvas.toDataURL('image/png');
    deliverPng(dataUrl, `HumanCore-Fiche-${cert.id}.png`);
  }

  global.HumanCoreSeal = { createSealSvg };
  global.HumanCoreExport = { downloadBadgePng, downloadCardPng };
})(window);
