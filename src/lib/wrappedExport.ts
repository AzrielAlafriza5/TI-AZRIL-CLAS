import type { WrappedSemesterTitle, WrappedSnapshotData } from '../types/index.ts';
import {
  buildFamiliarAnimalSvgString,
  buildTitleStampSvgString,
  loadSvgAsImage,
} from './wrappedTitleSvg.ts';
import {
  WRAPPED_MEDAL_TIERS_TOP_DOWN,
  resolvePersonalPrayer,
} from './wrappedMedals.ts';
import {
  WRAPPED_CHAPTER_PLATES,
  WRAPPED_COVER_PLATE,
  drawCanvasPaperTexture,
  loadRasterImage,
} from './wrappedPlates.ts';

export const WRAPPED_SLIDE_TITLES: string[] = [
  'Sampul Personal',
  'Kehadiran & Disiplin',
  'Perjalanan Tugas',
  'Poin & Peringkat',
  'XP, Level & Streak',
  'Materi & Apresiasi',
  'Gelar Kamu Semester Ini',
];

export function resolveWrappedSemesterTitle(
  snapshot: WrappedSnapshotData
): WrappedSemesterTitle {
  if (snapshot.semesterTitle) return snapshot.semesterTitle;
  return {
    id: 'penjelajah_bertumbuh',
    name: 'Penjelajah yang Bertumbuh',
    familiarName: 'Penyu',
    familiarMeaning: 'Pelan tapi pasti menuju versi terbaik',
    stampTopText: 'PENJELAJAH BERTUMBUH',
    stampBottomText: 'PELAN TAPI PASTI',
    reasonText:
      snapshot.assignments.submitted > 0
        ? `Kamu telah mengumpulkan ${snapshot.assignments.submitted} dari ${snapshot.assignments.totalAssigned} tugas kelas sepanjang periode ini. Setiap langkah kecilmu melangkah maju patut dirayakan dengan bangga!`
        : 'Perjalanan belajarmu baru saja membuka lembaran awal yang menjanjikan. Setiap langkah kecil dan kehadiranmu hari ini sedang membangun fondasi kuat untuk pencapaian besar di semester depan.',
    encouragement:
      'Setiap langkah kecil tetap membawamu maju—terus eksplorasi dan nikmati proses belajarmu di semester berikutnya!',
    standoutScore: 0,
    highlightMetric:
      snapshot.assignments.totalAssigned > 0
        ? `${snapshot.assignments.submitted}/${snapshot.assignments.totalAssigned} Tugas`
        : 'Langkah Bertumbuh',
  };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 8
): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let currentY = y;
  let linesDrawn = 0;

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
      linesDrawn++;
      if (linesDrawn >= maxLines - 1) {
        const remaining = [line, ...words.slice(i + 1)].join(' ');
        let clipped = remaining;
        while (clipped.length > 0 && ctx.measureText(`${clipped}...`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        ctx.fillText(remaining === clipped ? clipped : `${clipped}...`, x, currentY);
        return currentY + lineHeight;
      }
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBookFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  dark: boolean,
  slideIndex: number,
  totalSlides: number,
  studentName: string,
  editionTitle: string
) {
  if (dark) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#171A17');
    grad.addColorStop(1, '#101210');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle botanical-gold corner glow
    const glow = ctx.createRadialGradient(W * 0.85, H * 0.12, 20, W * 0.85, H * 0.12, 520);
    glow.addColorStop(0, 'rgba(181, 212, 93, 0.22)');
    glow.addColorStop(1, 'rgba(181, 212, 93, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Thin hardcover border
    ctx.strokeStyle = 'rgba(181, 212, 93, 0.35)';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 36);
    ctx.stroke();

    // Inner hairline
    ctx.strokeStyle = 'rgba(220, 236, 184, 0.14)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 64, 64, W - 128, H - 128, 28);
    ctx.stroke();
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#FBF9F4');
    grad.addColorStop(1, '#F2F6E8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle paper grain accent circle
    const glow = ctx.createRadialGradient(W * 0.9, H * 0.08, 10, W * 0.9, H * 0.08, 440);
    glow.addColorStop(0, 'rgba(181, 212, 93, 0.22)');
    glow.addColorStop(1, 'rgba(181, 212, 93, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Archival hairline border
    ctx.strokeStyle = '#D5E4B6';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 36);
    ctx.stroke();
  }

  // Tactile cotton-rag paper / woven bookcloth fiber grain overlay
  drawCanvasPaperTexture(ctx, W, H, dark);

  // Spine mark on left
  ctx.fillStyle = dark ? 'rgba(181, 212, 93, 0.2)' : 'rgba(62, 123, 39, 0.14)';
  ctx.fillRect(48, 140, 8, H - 280);

  // Header metadata
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = dark ? '#B5D45D' : '#3E7B27';
  ctx.fillText('IT AZRIL CLAS  ·  WRAPPED', 100, 126);

  ctx.textAlign = 'right';
  ctx.fillStyle = dark ? 'rgba(220, 236, 184, 0.72)' : '#6F7B68';
  ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`LEMBAR ${slideIndex + 1} / ${totalSlides}`, W - 100, 126);
  ctx.textAlign = 'left';

  // Hairline header rule
  ctx.strokeStyle = dark ? 'rgba(220, 236, 184, 0.16)' : '#D5E4B6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(100, 152);
  ctx.lineTo(W - 100, 152);
  ctx.stroke();

  // Footer
  ctx.strokeStyle = dark ? 'rgba(220, 236, 184, 0.16)' : '#D5E4B6';
  ctx.beginPath();
  ctx.moveTo(100, H - 134);
  ctx.lineTo(W - 100, H - 134);
  ctx.stroke();

  ctx.font = '500 20px "Inter", system-ui, sans-serif';
  ctx.fillStyle = dark ? 'rgba(220, 236, 184, 0.72)' : '#6F7B68';
  ctx.fillText(studentName, 100, H - 90);

  ctx.textAlign = 'right';
  ctx.fillText(editionTitle.slice(0, 34), W - 100, H - 90);
  ctx.textAlign = 'left';
}

function drawStatBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  sublabel: string,
  accentColor = '#FFFFFF'
) {
  ctx.fillStyle = 'rgba(35, 40, 34, 0.92)';
  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220, 236, 184, 0.74)';
  ctx.fillText(label, x + 30, y + 48);

  ctx.font = '700 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = accentColor;
  ctx.fillText(value, x + 30, y + 114);

  if (sublabel) {
    ctx.font = '500 19px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.78)';
    ctx.fillText(sublabel, x + 30, y + 150);
  }
}

export async function renderWrappedSlideDataUrl(
  snapshot: WrappedSnapshotData,
  slideIndex: number
): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');

  const total = WRAPPED_SLIDE_TITLES.length;
  const isDark = true;
  const isCoverOrFinal = slideIndex === 0 || slideIndex === 6;

  drawBookFrame(
    ctx,
    W,
    H,
    isDark,
    slideIndex,
    total,
    snapshot.student.fullName,
    snapshot.editionTitle
  );

  // Render subtle archival city / scholar engraving art matching each page
  if (isCoverOrFinal) {
    const coverImg = await loadRasterImage(WRAPPED_COVER_PLATE.src);
    if (coverImg) {
      ctx.save();
      drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 32);
      ctx.clip();
      ctx.globalAlpha = 0.22;
      const drawH = 420;
      ctx.drawImage(coverImg, 56, H - 56 - drawH, W - 112, drawH);
      ctx.globalAlpha = 1;
      const fade = ctx.createLinearGradient(0, H - 56 - drawH, 0, H - 56);
      fade.addColorStop(0, '#171A17');
      fade.addColorStop(0.55, 'rgba(23, 26, 23, 0.55)');
      fade.addColorStop(1, 'rgba(23, 26, 23, 0.15)');
      ctx.fillStyle = fade;
      ctx.fillRect(56, H - 56 - drawH, W - 112, drawH);
      ctx.restore();
    }
  } else if (WRAPPED_CHAPTER_PLATES[slideIndex]) {
    const plate = WRAPPED_CHAPTER_PLATES[slideIndex];
    const plateImg = await loadRasterImage(plate.src);
    if (plateImg) {
      const pw = 368;
      const ph = 152;
      const px = W - 100 - pw;
      const py = 174;

      // Warm parchment museum plate frame on dark obsidian cloth
      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, 16);
      ctx.fillStyle = '#EDE7D9';
      ctx.fill();
      ctx.clip();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.94;
      ctx.drawImage(plateImg, px, py, pw, ph);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, 16);
      ctx.strokeStyle = 'rgba(229, 193, 94, 0.40)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.font = 'italic 400 13px "Fraunces", Georgia, serif';
      ctx.fillStyle = 'rgba(220, 236, 184, 0.78)';
      ctx.fillText(plate.caption, W - 100, py + ph + 18);
      ctx.textAlign = 'left';
      ctx.restore();
    }
  }

  if (slideIndex === 0) {
    // Cover Slide + All 7 Medals & Familiar Animal Order (Bottom -> Top)
    ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText(snapshot.periodLabel || 'Edisi Spesial Personal', 100, 206);

    ctx.font = '700 56px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFFFFF';
    let y = wrapText(ctx, snapshot.editionTitle, 100, 272, W - 200, 64, 2);

    ctx.fillStyle = '#B5D45D';
    ctx.fillRect(100, y - 4, 104, 5);

    ctx.font = '500 20px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.78)';
    ctx.fillText('Khusus untuk', 100, y + 36);

    ctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    y = wrapText(ctx, snapshot.student.fullName, 100, y + 80, W - 200, 44, 1);

    ctx.font = '500 19px "Inter", system-ui, sans-serif';
    ctx.fillStyle = '#DCECB8';
    ctx.fillText(
      `NIM ${snapshot.student.nim}  ·  ${snapshot.student.className}  ·  ${snapshot.student.studyProgramName}`,
      100,
      y + 4
    );

    // Medals & Familiar Animal Ladder Panel
    const panelY = Math.max(y + 34, 424);
    const panelX = 92;
    const panelW = W - 184;
    const bottomLimit = H - 156;
    const panelH = bottomLimit - panelY;

    ctx.fillStyle = 'rgba(32, 37, 31, 0.94)';
    drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('SEMUA MEDALI & URUTAN FAMILIAR HEWAN', panelX + 34, panelY + 44);

    ctx.textAlign = 'right';
    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('▲ #1 PALING ATAS (1 → 7)', panelX + panelW - 34, panelY + 44);
    ctx.textAlign = 'left';

    ctx.font = '400 17px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.78)';
    ctx.fillText(
      'Urutan dari peringkat #1 paling atas hingga #7 (dasar) sebagai perbandingan bersama teman.',
      panelX + 34,
      panelY + 72
    );

    // Preload all 7 gold stamp SVGs in parallel
    const medalImgs = await Promise.all(
      WRAPPED_MEDAL_TIERS_TOP_DOWN.map((m) =>
        loadSvgAsImage(
          buildTitleStampSvgString(m.id, m.stampTopText, m.stampBottomText, `cov-${m.id}`)
        )
      )
    );

    const listTop = panelY + 94;
    const listAvailH = panelH - 138;
    const rowGap = 9;
    const rowH = Math.min(82, Math.floor((listAvailH - rowGap * 6) / 7));

    WRAPPED_MEDAL_TIERS_TOP_DOWN.forEach((medal, i) => {
      const ry = listTop + i * (rowH + rowGap);
      const isTop = medal.tier === 1;
      const isBottom = medal.tier === 7;

      ctx.fillStyle = isTop ? 'rgba(46, 40, 22, 0.92)' : 'rgba(22, 26, 21, 0.84)';
      drawRoundedRect(ctx, panelX + 26, ry, panelW - 52, rowH, 16);
      ctx.fill();
      ctx.strokeStyle = isTop
        ? 'rgba(229, 193, 94, 0.45)'
        : isBottom
          ? 'rgba(181, 212, 93, 0.25)'
          : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Tier number
      ctx.textAlign = 'center';
      ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isTop ? '#E5C15E' : isBottom ? '#B5D45D' : 'rgba(220, 236, 184, 0.78)';
      ctx.fillText(`${medal.tier}`, panelX + 58, ry + rowH / 2 + 8);
      ctx.textAlign = 'left';

      // Unique mini gold stamp SVG
      const iconSize = Math.min(54, rowH - 14);
      ctx.drawImage(
        medalImgs[i],
        panelX + 86,
        ry + (rowH - iconSize) / 2,
        iconSize,
        iconSize
      );

      // Familiar & title text
      const textX = panelX + 86 + iconSize + 18;
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isTop ? '#FFF2C2' : '#FFFFFF';
      ctx.fillText(medal.familiarName, textX, ry + rowH / 2 - 2);

      ctx.font = '500 17px "Inter", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
      ctx.fillText(`${medal.name}  ·  ${medal.familiarMeaning}`, textX, ry + rowH / 2 + 22);

      // Right tier label
      ctx.textAlign = 'right';
      ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isTop ? '#E5C15E' : isBottom ? '#B5D45D' : 'rgba(220, 236, 184, 0.6)';
      ctx.fillText(
        isTop ? 'TERATAS' : isBottom ? 'DASAR' : `URUTAN #${medal.tier}`,
        panelX + panelW - 46,
        ry + rowH / 2 + 5
      );
      ctx.textAlign = 'left';
    });

    // Bottom caption inside panel
    ctx.font = '500 15px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.7)';
    ctx.fillText('▼ #7 Paling Bawah (Awal Bertumbuh)', panelX + 34, panelY + panelH - 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('Lihat medali & familiar milikmu di lembar terakhir', panelX + panelW - 34, panelY + panelH - 18);
    ctx.textAlign = 'left';
  } else if (slideIndex === 1) {
    // Attendance
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 01  ·  KEHADIRAN & KEDISIPLINAN', 100, 240);

    ctx.font = '700 58px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.attendance.headline, 100, 320, W - 200, 68, 2);

    // Giant focal rate
    ctx.font = '800 164px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText(`${snapshot.attendance.rate}%`, 100, y + 150);

    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
    ctx.fillText(
      `Tingkat Kehadiran  ·  ${snapshot.attendance.hadir} dari ${snapshot.attendance.total} pertemuan`,
      100,
      y + 205
    );

    const cardY = y + 260;
    const boxW = (W - 224) / 2;
    drawStatBox(ctx, 100, cardY, boxW, 180, 'Hadir / Dispen', `${snapshot.attendance.hadir}`, 'Sesi dihadiri penuh', '#B5D45D');
    drawStatBox(ctx, 124 + boxW, cardY, boxW, 180, 'Rekor Hadir Beruntun', `${snapshot.attendance.bestMeetingStreak}x`, 'Pertemuan berturut-turut', '#FFFFFF');
    drawStatBox(ctx, 100, cardY + 204, boxW, 180, 'Izin & Sakit', `${snapshot.attendance.izin + snapshot.attendance.sakit}`, `${snapshot.attendance.izin} Izin · ${snapshot.attendance.sakit} Sakit`, '#E5C15E');
    drawStatBox(ctx, 124 + boxW, cardY + 204, boxW, 180, 'Alpha', `${snapshot.attendance.alpha}`, 'Tanpa keterangan', '#F28B96');

    ctx.font = '500 27px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.attendance.message, 100, cardY + 455, W - 200, 42, 4);
  } else if (slideIndex === 2) {
    // Assignments
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 02  ·  PERJALANAN TUGAS & KARYA', 100, 240);

    ctx.font = '700 56px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.assignments.headline, 100, 320, W - 200, 66, 2);

    ctx.font = '800 148px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${snapshot.assignments.completionRate}%`, 100, y + 140);

    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
    ctx.fillText(
      `Tugas Dituntaskan (${snapshot.assignments.submitted} dari ${snapshot.assignments.totalAssigned} tugas kelas)`,
      100,
      y + 195
    );

    const cardY = y + 250;
    const boxW = (W - 224) / 2;
    drawStatBox(
      ctx,
      100,
      cardY,
      boxW,
      180,
      'Rata-Rata Nilai',
      snapshot.assignments.avgScore !== null ? `${snapshot.assignments.avgScore}` : '—',
      `${snapshot.assignments.graded} tugas dinilai`,
      '#B5D45D'
    );
    drawStatBox(
      ctx,
      124 + boxW,
      cardY,
      boxW,
      180,
      'Skor Tertinggi',
      snapshot.assignments.bestScore !== null ? `${snapshot.assignments.bestScore}` : '—',
      'Nilai terbaikmu',
      '#E5C15E'
    );

    // Best assignment card
    ctx.fillStyle = 'rgba(36, 44, 31, 0.94)';
    drawRoundedRect(ctx, 100, cardY + 206, W - 200, 155, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(181, 212, 93, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText('TUGAS PALING MENONJOL', 136, cardY + 256);
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    wrapText(
      ctx,
      snapshot.assignments.bestAssignmentTitle || 'Siap mengukir karya pertamamu!',
      136,
      cardY + 306,
      W - 272,
      40,
      2
    );

    ctx.font = '500 27px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.assignments.message, 100, cardY + 435, W - 200, 42, 4);
  } else if (slideIndex === 3) {
    // Points & Rank
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 03  ·  POIN AKADEMIK & PERINGKAT', 100, 240);

    ctx.font = '700 56px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.points.headline, 100, 320, W - 200, 66, 2);

    ctx.font = '800 144px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    const hasTop5Badge = Boolean(snapshot.points.everTop5 && snapshot.points.bestRankEver);
    if (hasTop5Badge) {
      ctx.fillText(`${snapshot.points.totalPoints.toLocaleString('id-ID')}`, 100, y + 138, 490);
    } else {
      ctx.fillText(`${snapshot.points.totalPoints.toLocaleString('id-ID')}`, 100, y + 138);
    }

    if (snapshot.points.everTop5 && snapshot.points.bestRankEver) {
      const badgeW = 360;
      const badgeH = 118;
      const badgeX = W - 100 - badgeW;
      const badgeY = y + 36;
      ctx.fillStyle = 'rgba(42, 37, 22, 0.95)';
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 22);
      ctx.fill();
      ctx.strokeStyle = '#E5C15E';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#E5C15E';
      ctx.fillText('PERNAH 5 BESAR LEADERBOARD', badgeX + badgeW / 2, badgeY + 34);

      ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(
        `Terbaik #${snapshot.points.bestRankEver} / ${snapshot.points.bestRankTotal ?? ''}`,
        badgeX + badgeW / 2,
        badgeY + 74
      );

      ctx.font = '500 15px "Inter", system-ui, sans-serif';
      ctx.fillStyle = '#DCECB8';
      const scopeSub = snapshot.points.bestRankScopeLabel ?? 'Leaderboard';
      ctx.fillText(scopeSub.slice(0, 30), badgeX + badgeW / 2, badgeY + 100);
      ctx.textAlign = 'left';
    }

    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
    ctx.fillText(`Total Poin Akademik  ·  Andalan: ${snapshot.points.topSourceLabel}`, 100, y + 190);

    const cardY = y + 240;
    const boxW = (W - 224) / 2;
    drawStatBox(
      ctx,
      100,
      cardY,
      boxW,
      176,
      `Ranking ${snapshot.student.className}`,
      snapshot.points.classRank > 0 ? `#${snapshot.points.classRank}` : '—',
      `dari ${snapshot.points.classTotal} mahasiswa`,
      '#FFFFFF'
    );
    drawStatBox(
      ctx,
      124 + boxW,
      cardY,
      boxW,
      176,
      `Ranking ${snapshot.student.studyProgramName}`,
      snapshot.points.programRank > 0 ? `#${snapshot.points.programRank}` : '—',
      `dari ${snapshot.points.programTotal} mahasiswa`,
      '#B5D45D'
    );

    // Breakdown list
    const items = [
      { label: 'Absensi & Kehadiran', val: snapshot.points.fromAttendance },
      { label: 'Tugas & Penilaian', val: snapshot.points.fromAssignments },
      { label: 'Keaktifan Diskusi & Tanya Jawab', val: snapshot.points.fromActivity },
      { label: 'Bonus & Penyesuaian', val: snapshot.points.fromBonus },
    ];
    let ly = cardY + 230;
    for (const it of items) {
      ctx.fillStyle = 'rgba(35, 40, 34, 0.90)';
      drawRoundedRect(ctx, 100, ly, W - 200, 68, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '600 23px "Inter", system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(it.label, 128, ly + 42);

      ctx.textAlign = 'right';
      ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#B5D45D';
      ctx.fillText(`${it.val >= 0 ? '+' : ''}${it.val} Poin`, W - 128, ly + 42);
      ctx.textAlign = 'left';
      ly += 82;
    }

    ctx.font = '500 26px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.points.message, 100, ly + 40, W - 200, 39, 3);
  } else if (slideIndex === 4) {
    // XP, Level & Streak
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 04  ·  XP, LEVEL & DAILY STREAK', 100, 240);

    ctx.font = '700 56px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.growth.headline, 100, 320, W - 200, 66, 2);

    ctx.fillStyle = 'rgba(36, 44, 31, 0.94)';
    drawRoundedRect(ctx, 100, y + 36, W - 200, 220, 30);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.30)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText(`LEVEL ${snapshot.growth.currentLevel}`, 144, y + 98);

    ctx.font = '700 54px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(snapshot.growth.levelTitle, 144, y + 165);

    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#DCECB8';
    ctx.fillText(
      `${snapshot.growth.totalExp.toLocaleString('id-ID')} Total EXP  ·  ${snapshot.growth.totalLoginDays} Hari Aktif Login`,
      144,
      y + 216
    );

    const cardY = y + 290;
    const boxW = (W - 224) / 2;
    drawStatBox(ctx, 100, cardY, boxW, 184, 'Best Login Streak', `${snapshot.growth.bestStreak} Hari`, 'Rekor berturut-turut', '#E5C15E');
    drawStatBox(ctx, 124 + boxW, cardY, boxW, 184, 'Streak Saat Ini', `${snapshot.growth.currentStreak} Hari`, 'Terus nyalakan!', '#FFFFFF');
    drawStatBox(ctx, 100, cardY + 208, boxW, 184, 'Pencapaian Terbuka', `${snapshot.growth.achievementsCount}`, 'Badge streak diraih', '#B5D45D');
    drawStatBox(ctx, 124 + boxW, cardY + 208, boxW, 184, 'Materi Selesai', `${snapshot.growth.materialsPercent}%`, `${snapshot.growth.materialsCompleted} dari ${snapshot.growth.materialsTotal} materi`, '#FFFFFF');

    ctx.font = '500 27px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.growth.message, 100, cardY + 462, W - 200, 42, 4);
  } else if (slideIndex === 5) {
    // Honors & Proud Moments
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 05  ·  APRESIASI & PENCAPAIAN TERBAIK', 100, 240);

    ctx.font = '700 56px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, 'Hal yang Paling Membanggakan Darimu', 100, 320, W - 200, 66, 2);

    let hy = y + 44;
    for (const honor of snapshot.honors.slice(0, 4)) {
      ctx.fillStyle = 'rgba(35, 40, 34, 0.92)';
      drawRoundedRect(ctx, 100, hy, W - 200, 152, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(229, 193, 94, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(honor.title, 138, hy + 62);

      ctx.textAlign = 'right';
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#E5C15E';
      ctx.fillText(honor.metric, W - 138, hy + 62);
      ctx.textAlign = 'left';

      ctx.font = '500 23px "Inter", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
      wrapText(ctx, honor.description, 138, hy + 108, W - 276, 32, 2);
      hy += 178;
    }
  } else {
    // Final Slide: "Gelar Kamu Semester Ini" + Personal Heartfelt Prayer (ZERO buttons/controls)
    const semesterTitle = resolveWrappedSemesterTitle(snapshot);
    const personalPrayer = resolvePersonalPrayer(snapshot);

    // Subtle warm gold halo behind emblem & animal
    const goldGlow = ctx.createRadialGradient(W * 0.5, 535, 24, W * 0.5, 535, 420);
    goldGlow.addColorStop(0, 'rgba(229, 193, 94, 0.20)');
    goldGlow.addColorStop(0.6, 'rgba(181, 212, 93, 0.08)');
    goldGlow.addColorStop(1, 'rgba(23, 26, 23, 0)');
    ctx.fillStyle = goldGlow;
    ctx.fillRect(48, 160, W - 96, H - 300);

    // Centered Eyebrow
    ctx.textAlign = 'center';
    ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('GELAR KAMU SEMESTER INI', W / 2, 198);

    // Student Name
    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#DCECB8';
    ctx.fillText(snapshot.student.fullName, W / 2, 238);

    // Large Title Typography
    ctx.font = '700 50px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    const titleEndY = wrapText(ctx, semesterTitle.name, W / 2, 298, W - 180, 56, 2);

    // Subtle gold hairline under title
    const divY = Math.max(titleEndY - 12, 324);
    ctx.fillStyle = '#E5C15E';
    ctx.fillRect(W / 2 - 54, divY, 108, 4);

    // Center artwork panel: Gold Stamp SVG + Familiar Animal SVG
    const artTopY = divY + 20;
    const panelH = 248;
    ctx.fillStyle = 'rgba(35, 40, 34, 0.86)';
    drawRoundedRect(ctx, 96, artTopY, W - 192, panelH, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Load and draw SVGs cleanly onto Canvas
    const stampSvg = buildTitleStampSvgString(
      semesterTitle.id,
      semesterTitle.stampTopText,
      semesterTitle.stampBottomText,
      'export-stamp'
    );
    const animalSvg = buildFamiliarAnimalSvgString(semesterTitle.id);

    const [stampImg, animalImg] = await Promise.all([
      loadSvgAsImage(stampSvg),
      loadSvgAsImage(animalSvg),
    ]);

    // Left: Circular gold seal slightly tilted for authentic stamp impression
    ctx.save();
    ctx.translate(310, artTopY + panelH / 2);
    ctx.rotate(-0.12);
    ctx.drawImage(stampImg, -102, -102, 204, 204);
    ctx.restore();

    // Subtle vertical divider between stamp & familiar
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(492, artTopY + 34);
    ctx.lineTo(492, artTopY + panelH - 34);
    ctx.stroke();

    // Right: Familiar animal SVG + Name + Meaning
    ctx.drawImage(animalImg, 586, artTopY + 10, 234, 164);
    ctx.font = '700 24px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`Familiar: ${semesterTitle.familiarName}`, 703, artTopY + 198);

    ctx.font = '500 17px "Inter", system-ui, sans-serif';
    ctx.fillStyle = '#DCECB8';
    wrapText(ctx, semesterTitle.familiarMeaning, 703, artTopY + 224, 370, 20, 2);

    // Highlight metric caption
    const metricY = artTopY + panelH + 34;
    ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText(semesterTitle.highlightMetric.toUpperCase(), W / 2, metricY);

    // Explanation Card (2–3 sentences citing real numbers)
    const reasonCardY = metricY + 18;
    const reasonCardH = 148;
    ctx.fillStyle = '#232822';
    drawRoundedRect(ctx, 96, reasonCardY, W - 192, reasonCardH, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(181, 212, 93, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '500 20px "Inter", system-ui, sans-serif';
    ctx.fillStyle = '#F5FAEA';
    wrapText(ctx, semesterTitle.reasonText, W / 2, reasonCardY + 42, W - 250, 30, 4);

    // Personal Heartfelt Prayer & Wishes Card
    const prayerCardY = reasonCardY + reasonCardH + 22;
    const prayerCardH = 228;
    ctx.fillStyle = 'rgba(32, 36, 29, 0.96)';
    drawRoundedRect(ctx, 96, prayerCardY, W - 192, prayerCardH, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.40)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText("DO'A & HARAPAN BAIK UNTUKMU", W / 2, prayerCardY + 40);

    ctx.font = 'italic 500 20px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF7DF';
    wrapText(ctx, personalPrayer, W / 2, prayerCardY + 80, W - 260, 31, 5);

    // Subtle encouraging line below prayer card
    const encY = Math.min(prayerCardY + prayerCardH + 38, H - 180);
    ctx.font = 'italic 500 19px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#EBD284';
    wrapText(ctx, `“${semesterTitle.encouragement}”`, W / 2, encY, W - 220, 26, 2);

    // Reset alignment for downstream callers
    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/png');
}

export function triggerImageDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function buildWrappedSlideFileName(
  snapshot: WrappedSnapshotData,
  slideIndex: number
): string {
  const safeName = snapshot.student.fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const safeSlide = WRAPPED_SLIDE_TITLES[slideIndex]
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `wrapped-${safeName || 'mahasiswa'}-lembar-${slideIndex + 1}-${safeSlide}.png`;
}
