import type { AdminWrappedSnapshotData } from '../types/index.ts';
import {
  buildFamiliarAnimalSvgString,
  buildTitleStampSvgString,
  loadSvgAsImage,
} from './wrappedTitleSvg.ts';
import {
  ADMIN_WRAPPED_CHAPTER_PLATES,
  WRAPPED_COVER_PLATE,
  drawCanvasPaperTexture,
  loadRasterImage,
} from './wrappedPlates.ts';
import { ADMIN_WRAPPED_MEDAL_TIERS_TOP_DOWN } from './wrappedMedals.ts';

export const ADMIN_WRAPPED_SLIDE_TITLES: string[] = [
  'Sampul Pengajar',
  'Jangkauan & Kehadiran',
  'Tugas & Penilaian',
  'Energi & Poin Kelas',
  'Status & Aktivitas Admin',
  'Jejak Membanggakan',
  'Gelar Pengajar Semester Ini',
];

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
  adminName: string,
  editionTitle: string
) {
  if (dark) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#171A17');
    grad.addColorStop(1, '#101210');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.85, H * 0.12, 20, W * 0.85, H * 0.12, 520);
    glow.addColorStop(0, 'rgba(229, 193, 94, 0.20)');
    glow.addColorStop(1, 'rgba(229, 193, 94, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(229, 193, 94, 0.35)';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 36);
    ctx.stroke();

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

    const glow = ctx.createRadialGradient(W * 0.9, H * 0.08, 10, W * 0.9, H * 0.08, 440);
    glow.addColorStop(0, 'rgba(181, 212, 93, 0.22)');
    glow.addColorStop(1, 'rgba(181, 212, 93, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#D5E4B6';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 36);
    ctx.stroke();
  }

  drawCanvasPaperTexture(ctx, W, H, dark);

  ctx.fillStyle = dark ? 'rgba(229, 193, 94, 0.25)' : 'rgba(62, 123, 39, 0.14)';
  ctx.fillRect(48, 140, 8, H - 280);

  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = dark ? '#E5C15E' : '#3E7B27';
  ctx.fillText('IT AZRIL CLAS  ·  WRAPPED ADMIN', 100, 126);

  ctx.textAlign = 'right';
  ctx.fillStyle = dark ? 'rgba(220, 236, 184, 0.72)' : '#6F7B68';
  ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`LEMBAR ${slideIndex + 1} / ${totalSlides}`, W - 100, 126);
  ctx.textAlign = 'left';

  ctx.strokeStyle = dark ? 'rgba(220, 236, 184, 0.16)' : '#D5E4B6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(100, 152);
  ctx.lineTo(W - 100, 152);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(100, H - 134);
  ctx.lineTo(W - 100, H - 134);
  ctx.stroke();

  ctx.font = '500 20px "Inter", system-ui, sans-serif';
  ctx.fillStyle = dark ? 'rgba(220, 236, 184, 0.72)' : '#6F7B68';
  ctx.fillText(adminName, 100, H - 90);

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

  ctx.font = '700 52px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = accentColor;
  ctx.fillText(value, x + 30, y + 112);

  if (sublabel) {
    ctx.font = '500 19px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.78)';
    ctx.fillText(sublabel, x + 30, y + 148);
  }
}

export async function renderAdminWrappedSlideDataUrl(
  snapshot: AdminWrappedSnapshotData,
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

  const total = ADMIN_WRAPPED_SLIDE_TITLES.length;
  const isDark = true;
  const isCoverOrFinal = slideIndex === 0 || slideIndex === 6;

  drawBookFrame(
    ctx,
    W,
    H,
    isDark,
    slideIndex,
    total,
    snapshot.admin.fullName,
    snapshot.editionTitle
  );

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
  } else if (ADMIN_WRAPPED_CHAPTER_PLATES[slideIndex]) {
    const plate = ADMIN_WRAPPED_CHAPTER_PLATES[slideIndex];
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
    ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText(snapshot.periodLabel || 'Edisi Khusus Pengajar', 100, 206);

    ctx.font = '700 58px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFFFFF';
    let y = wrapText(ctx, snapshot.editionTitle, 100, 274, W - 200, 66, 2);

    ctx.fillStyle = '#E5C15E';
    ctx.fillRect(100, y - 4, 104, 5);

    ctx.font = '500 20px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.78)';
    ctx.fillText('Edisi Khusus Pengajar & Administrator', 100, y + 36);

    ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    y = wrapText(ctx, snapshot.admin.fullName, 100, y + 82, W - 200, 46, 1);

    ctx.font = '500 19px "Inter", system-ui, sans-serif';
    ctx.fillStyle = '#DCECB8';
    ctx.fillText(
      `${snapshot.overview.totalPrograms} Prodi  ·  ${snapshot.overview.totalClasses} Kelas  ·  ${snapshot.overview.totalStudents} Mahasiswa`,
      100,
      y + 6
    );

    // 5 Distinct Admin Medals & Educator Familiar Ladder Panel
    const panelY = Math.max(y + 42, 434);
    const panelX = 92;
    const panelW = W - 184;
    const bottomLimit = H - 156;
    const panelH = bottomLimit - panelY;

    ctx.fillStyle = 'rgba(32, 37, 31, 0.94)';
    drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('MEDALI & FAMILIAR KHUSUS PENGAJAR', panelX + 34, panelY + 46);

    ctx.textAlign = 'right';
    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('▲ #1 PALING ATAS (1 → 5)', panelX + panelW - 34, panelY + 46);
    ctx.textAlign = 'left';

    ctx.font = '400 17px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.78)';
    ctx.fillText(
      'Eksklusif untuk admin & pengajar — berbeda dari medali & familiar mahasiswa.',
      panelX + 34,
      panelY + 74
    );

    const medalImgs = await Promise.all(
      ADMIN_WRAPPED_MEDAL_TIERS_TOP_DOWN.map((m) =>
        loadSvgAsImage(
          buildTitleStampSvgString(m.id, m.stampTopText, m.stampBottomText, `acov-${m.id}`)
        )
      )
    );

    const listTop = panelY + 102;
    const listAvailH = panelH - 148;
    const rowGap = 14;
    const rowH = Math.min(104, Math.floor((listAvailH - rowGap * 4) / 5));

    ADMIN_WRAPPED_MEDAL_TIERS_TOP_DOWN.forEach((medal, i) => {
      const ry = listTop + i * (rowH + rowGap);
      const isTop = medal.tier === 1;
      const isBottom = medal.tier === 5;

      ctx.fillStyle = isTop ? 'rgba(46, 36, 22, 0.94)' : 'rgba(22, 26, 21, 0.84)';
      drawRoundedRect(ctx, panelX + 26, ry, panelW - 52, rowH, 18);
      ctx.fill();
      ctx.strokeStyle = isTop
        ? 'rgba(229, 193, 94, 0.48)'
        : isBottom
          ? 'rgba(181, 212, 93, 0.25)'
          : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isTop ? '#E5C15E' : isBottom ? '#B5D45D' : 'rgba(220, 236, 184, 0.78)';
      ctx.fillText(`${medal.tier}`, panelX + 60, ry + rowH / 2 + 8);
      ctx.textAlign = 'left';

      const iconSize = Math.min(68, rowH - 18);
      ctx.drawImage(
        medalImgs[i],
        panelX + 90,
        ry + (rowH - iconSize) / 2,
        iconSize,
        iconSize
      );

      const textX = panelX + 90 + iconSize + 20;
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isTop ? '#FFF2C2' : '#FFFFFF';
      ctx.fillText(medal.familiarName, textX, ry + rowH / 2 - 4);

      ctx.font = '500 17px "Inter", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
      wrapText(
        ctx,
        `${medal.name}  ·  ${medal.familiarMeaning}`,
        textX,
        ry + rowH / 2 + 22,
        panelW - (textX - panelX) - 165,
        22,
        2
      );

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

    ctx.font = '500 15px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.7)';
    ctx.fillText('▼ #5 Dasar (Penjaga Arah Kelas)', panelX + 34, panelY + panelH - 20);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('Lihat medali pengajarmu di lembar terakhir', panelX + panelW - 34, panelY + panelH - 20);
    ctx.textAlign = 'left';
  } else if (slideIndex === 1) {
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 01  ·  JANGKAUAN & KEHADIRAN KELAS', 100, 240);

    ctx.font = '700 56px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.attendance.headline, 100, 320, W - 200, 66, 2);

    ctx.font = '800 160px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText(`${snapshot.attendance.rate}%`, 100, y + 148);

    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
    ctx.fillText(
      `Kehadiran Keseluruhan  ·  ${snapshot.attendance.hadir.toLocaleString('id-ID')} dari ${snapshot.attendance.totalRecords.toLocaleString('id-ID')} catatan`,
      100,
      y + 202
    );

    const cardY = y + 256;
    const boxW = (W - 224) / 2;
    drawStatBox(ctx, 100, cardY, boxW, 180, 'Sesi Pertemuan', `${snapshot.attendance.meetingsRecorded}`, 'Tercatat di sistem', '#FFFFFF');
    drawStatBox(ctx, 124 + boxW, cardY, boxW, 180, 'Sesi Luring', `${snapshot.attendance.offlineSessionsCount}`, 'Jadwal dibuat', '#B5D45D');
    drawStatBox(ctx, 100, cardY + 204, boxW, 180, 'Izin & Sakit', `${snapshot.attendance.izin + snapshot.attendance.sakit}`, `${snapshot.attendance.izin} Izin · ${snapshot.attendance.sakit} Sakit`, '#E5C15E');
    drawStatBox(ctx, 124 + boxW, cardY + 204, boxW, 180, 'Kelas Paling Rajin', snapshot.attendance.topClassRate !== null ? `${snapshot.attendance.topClassRate}%` : '—', snapshot.attendance.topClassName ?? 'Menunggu data', '#B5D45D');

    ctx.font = '500 26px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.attendance.message, 100, cardY + 450, W - 200, 40, 4);
  } else if (slideIndex === 2) {
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 02  ·  TUGAS, KARYA & PENILAIAN', 100, 240);

    ctx.font = '700 54px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.assignments.headline, 100, 320, W - 200, 64, 2);

    ctx.font = '800 148px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${snapshot.assignments.gradingRate}%`, 100, y + 140);

    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
    ctx.fillText(
      `Kiriman Dinilai (${snapshot.assignments.gradedSubmissions} dari ${snapshot.assignments.totalSubmissions} tugas masuk)`,
      100,
      y + 194
    );

    const cardY = y + 248;
    const boxW = (W - 224) / 2;
    drawStatBox(ctx, 100, cardY, boxW, 180, 'Tugas Diterbitkan', `${snapshot.assignments.totalAssignments}`, 'Untuk semua kelas', '#FFFFFF');
    drawStatBox(ctx, 124 + boxW, cardY, boxW, 180, 'Rata-Rata Nilai', snapshot.assignments.avgScore !== null ? `${snapshot.assignments.avgScore}` : '—', 'Seluruh kelas', '#B5D45D');

    ctx.fillStyle = 'rgba(36, 44, 31, 0.94)';
    drawRoundedRect(ctx, 100, cardY + 206, W - 200, 155, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(181, 212, 93, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText('TUGAS PALING BANYAK DIKUMPULKAN', 136, cardY + 256);
    ctx.font = '700 31px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    wrapText(
      ctx,
      snapshot.assignments.popularAssignmentTitle
        ? `${snapshot.assignments.popularAssignmentTitle} (${snapshot.assignments.popularAssignmentCount} kiriman)`
        : 'Menunggu pengumpulan tugas pertama',
      136,
      cardY + 306,
      W - 272,
      40,
      2
    );

    ctx.font = '500 26px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.assignments.message, 100, cardY + 432, W - 200, 40, 4);
  } else if (slideIndex === 3) {
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 03  ·  ENERGI, POIN & MATERI', 100, 240);

    ctx.font = '700 54px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.engagement.headline, 100, 320, W - 200, 64, 2);

    ctx.font = '800 132px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText(`${snapshot.engagement.totalPointsAwarded.toLocaleString('id-ID')}`, 100, y + 130);

    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 236, 184, 0.82)';
    ctx.fillText('Total Poin Akademik yang Disalurkan', 100, y + 182);

    const cardY = y + 232;
    const boxW = (W - 224) / 2;
    drawStatBox(ctx, 100, cardY, boxW, 174, 'Materi Terbit', `${snapshot.engagement.totalMaterials}`, `${snapshot.engagement.materialsCompleted} selesai dibaca`, '#FFFFFF');
    drawStatBox(
      ctx,
      124 + boxW,
      cardY,
      boxW,
      174,
      'Puncak Klasemen',
      snapshot.engagement.topStudentPoints > 0 ? `${snapshot.engagement.topStudentPoints.toLocaleString('id-ID')}` : '—',
      snapshot.engagement.topStudentName
        ? `${snapshot.engagement.topStudentName.slice(0, 18)} (${snapshot.engagement.topStudentClass})`
        : 'Belum ada poin',
      '#E5C15E'
    );

    const items = [
      { label: 'Poin Absensi & Kehadiran', val: snapshot.engagement.pointsFromAttendance },
      { label: 'Poin Tugas & Penilaian', val: snapshot.engagement.pointsFromAssignments },
      { label: 'Poin Keaktifan & Diskusi', val: snapshot.engagement.pointsFromActivity },
      { label: 'Bonus & Penyesuaian', val: snapshot.engagement.pointsFromBonus },
    ];
    let ly = cardY + 220;
    for (const it of items) {
      ctx.fillStyle = 'rgba(35, 40, 34, 0.90)';
      drawRoundedRect(ctx, 100, ly, W - 200, 66, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '600 22px "Inter", system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(it.label, 128, ly + 41);

      ctx.textAlign = 'right';
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#B5D45D';
      ctx.fillText(`${it.val >= 0 ? '+' : ''}${it.val.toLocaleString('id-ID')}`, W - 128, ly + 41);
      ctx.textAlign = 'left';
      ly += 80;
    }

    ctx.font = '500 25px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.engagement.message, 100, ly + 36, W - 200, 38, 3);
  } else if (slideIndex === 4) {
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 04  ·  STATUS KELAS & AKTIVITAS ADMIN', 100, 240);

    ctx.font = '700 54px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, snapshot.operations.headline, 100, 320, W - 200, 64, 2);

    ctx.fillStyle = 'rgba(36, 44, 31, 0.94)';
    drawRoundedRect(ctx, 100, y + 36, W - 200, 200, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.30)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('SEBARAN STATUS MAHASISWA', 142, y + 90);
    ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${snapshot.overview.statusHijau} Lulus   ·   ${snapshot.overview.statusNetral} Aktif   ·   ${snapshot.overview.statusMerah} AFK`, 142, y + 160);

    const cardY = y + 272;
    const boxW = (W - 224) / 2;
    drawStatBox(ctx, 100, cardY, boxW, 184, 'Edisi Wrapped', `${snapshot.operations.wrappedEditionsPublished}`, `${snapshot.operations.wrappedTotalOpened} kali dibuka`, '#FFFFFF');
    drawStatBox(ctx, 124 + boxW, cardY, boxW, 184, 'Impor Excel', `${snapshot.operations.excelImportsCount}`, 'Riwayat pembaruan', '#B5D45D');
    drawStatBox(ctx, 100, cardY + 208, boxW, 184, 'Hari Aktif Mahasiswa', `${snapshot.operations.totalLoginDays.toLocaleString('id-ID')}`, 'Akumulasi login', '#E5C15E');
    drawStatBox(ctx, 124 + boxW, cardY + 208, boxW, 184, 'Aksi Pengelolaan', `${snapshot.operations.auditActionsCount.toLocaleString('id-ID')}`, 'Tercatat di sistem', '#FFFFFF');

    ctx.font = '500 26px "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245, 250, 234, 0.88)';
    wrapText(ctx, snapshot.operations.message, 100, cardY + 462, W - 200, 40, 4);
  } else if (slideIndex === 5) {
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('BAB 05  ·  JEJAK PALING MEMBANGGAKAN', 100, 240);

    ctx.font = '700 54px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    let y = wrapText(ctx, 'Sorotan Perjalanan Mengajarmu', 100, 320, W - 200, 64, 2);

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
    const semesterTitle = snapshot.semesterTitle;

    const goldGlow = ctx.createRadialGradient(W * 0.5, 595, 24, W * 0.5, 595, 420);
    goldGlow.addColorStop(0, 'rgba(229, 193, 94, 0.22)');
    goldGlow.addColorStop(0.6, 'rgba(181, 212, 93, 0.08)');
    goldGlow.addColorStop(1, 'rgba(23, 26, 23, 0)');
    ctx.fillStyle = goldGlow;
    ctx.fillRect(48, 160, W - 96, H - 300);

    ctx.textAlign = 'center';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#E5C15E';
    ctx.fillText('GELAR PENGAJAR SEMESTER INI', W / 2, 208);

    ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#DCECB8';
    ctx.fillText(snapshot.admin.fullName, W / 2, 254);

    ctx.font = '700 58px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFF6D8';
    const titleEndY = wrapText(ctx, semesterTitle.name, W / 2, 326, W - 180, 66, 2);

    const divY = Math.max(titleEndY - 10, 366);
    ctx.fillStyle = '#E5C15E';
    ctx.fillRect(W / 2 - 58, divY, 116, 4);

    const artTopY = divY + 26;
    const panelH = 290;
    ctx.fillStyle = 'rgba(35, 40, 34, 0.86)';
    drawRoundedRect(ctx, 96, artTopY, W - 192, panelH, 30);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 94, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const stampSvg = buildTitleStampSvgString(
      semesterTitle.id,
      semesterTitle.stampTopText,
      semesterTitle.stampBottomText,
      'admin-export-stamp'
    );
    const animalSvg = buildFamiliarAnimalSvgString(semesterTitle.id);

    const [stampImg, animalImg] = await Promise.all([
      loadSvgAsImage(stampSvg),
      loadSvgAsImage(animalSvg),
    ]);

    ctx.save();
    ctx.translate(310, artTopY + panelH / 2);
    ctx.rotate(-0.12);
    ctx.drawImage(stampImg, -116, -116, 232, 232);
    ctx.restore();

    ctx.strokeStyle = 'rgba(229, 193, 94, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(492, artTopY + 42);
    ctx.lineTo(492, artTopY + panelH - 42);
    ctx.stroke();

    ctx.drawImage(animalImg, 566, artTopY + 14, 274, 192);
    ctx.font = '700 26px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`Familiar: ${semesterTitle.familiarName}`, 703, artTopY + 232);

    ctx.font = '500 18px "Inter", system-ui, sans-serif';
    ctx.fillStyle = '#DCECB8';
    wrapText(ctx, semesterTitle.familiarMeaning, 703, artTopY + 260, 380, 22, 2);

    const metricY = artTopY + panelH + 40;
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B5D45D';
    ctx.fillText(semesterTitle.highlightMetric.toUpperCase(), W / 2, metricY);

    const reasonCardY = metricY + 22;
    const reasonCardH = 200;
    ctx.fillStyle = '#232822';
    drawRoundedRect(ctx, 96, reasonCardY, W - 192, reasonCardH, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(181, 212, 93, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '500 24px "Inter", system-ui, sans-serif';
    ctx.fillStyle = '#F5FAEA';
    wrapText(ctx, semesterTitle.reasonText, W / 2, reasonCardY + 56, W - 260, 37, 4);

    ctx.font = 'italic 500 23px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#EBD284';
    wrapText(
      ctx,
      `“${semesterTitle.encouragement}”`,
      W / 2,
      reasonCardY + reasonCardH + 46,
      W - 220,
      34,
      3
    );

    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/png');
}

export function buildAdminWrappedSlideFileName(
  snapshot: AdminWrappedSnapshotData,
  slideIndex: number
): string {
  const safeName = snapshot.admin.fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const safeSlide = ADMIN_WRAPPED_SLIDE_TITLES[slideIndex]
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `wrapped-admin-${safeName || 'pengajar'}-lembar-${slideIndex + 1}-${safeSlide}.png`;
}
