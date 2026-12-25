import athensImg from '../assets/images/wrapped_bab1_athens_1798205205202.jpg';
import alexandriaImg from '../assets/images/wrapped_bab2_alexandria_1798205207195.jpg';
import florenceImg from '../assets/images/wrapped_bab3_florence_1798205205037.jpg';
import kyotoImg from '../assets/images/wrapped_bab4_kyoto_1798205207483.jpg';
import scholarsImg from '../assets/images/wrapped_bab5_scholars_1798205207465.jpg';
import coverArchImg from '../assets/images/wrapped_cover_arch_1798205205886.jpg';

export interface WrappedPlateInfo {
  src: string;
  alt: string;
  caption: string;
}

export const WRAPPED_COVER_PLATE: WrappedPlateInfo = {
  src: coverArchImg,
  alt: 'Ilustrasi menara jam dan lengkungan botani klasik pada sampul buku',
  caption: 'Arsip Klasik · IT AZRIL CLAS',
};

export const WRAPPED_CHAPTER_PLATES: Record<number, WrappedPlateInfo> = {
  1: {
    src: athensImg,
    alt: 'Etsa arsitektur Akademi Athena dan Parthenon klasik',
    caption: 'Fig. 01 · Akademi Athena — Simbol kedisiplinan dan kehadiran',
  },
  2: {
    src: alexandriaImg,
    alt: 'Etsa interior Perpustakaan Besar Alexandria dan para cendekiawan',
    caption: 'Fig. 02 · Perpustakaan Alexandria — Ruang lahirnya karya dan tugas',
  },
  3: {
    src: florenceImg,
    alt: 'Etsa cakrawala kota Firenze era Renaisans dan kubah Duomo',
    caption: 'Fig. 03 · Kota Firenze — Menara prestasi dan puncak peringkat',
  },
  4: {
    src: kyotoImg,
    alt: 'Etsa pagoda lima tingkat di Kyoto dan tangga batu menanjak',
    caption: 'Fig. 04 · Pagoda Kyoto — Ketekunan langkah demi langkah',
  },
  5: {
    src: scholarsImg,
    alt: 'Etsa tokoh cendekiawan sejarah bersama bola armilar dan buku',
    caption: 'Fig. 05 · Cendekiawan Klasik — Warisan ilmu dan apresiasi tertinggi',
  },
};

export const ADMIN_WRAPPED_CHAPTER_PLATES: Record<number, WrappedPlateInfo> = {
  1: {
    src: athensImg,
    alt: 'Etsa arsitektur Akademi Athena dan Parthenon klasik',
    caption: 'Fig. 01 · Akademi Athena — Jangkauan kelas dan kehadiran bersama',
  },
  2: {
    src: alexandriaImg,
    alt: 'Etsa interior Perpustakaan Besar Alexandria dan para cendekiawan',
    caption: 'Fig. 02 · Perpustakaan Alexandria — Penilaian karya mahasiswa',
  },
  3: {
    src: florenceImg,
    alt: 'Etsa cakrawala kota Firenze era Renaisans dan kubah Duomo',
    caption: 'Fig. 03 · Kota Firenze — Energi poin dan kemajuan seluruh kelas',
  },
  4: {
    src: kyotoImg,
    alt: 'Etsa pagoda lima tingkat di Kyoto dan tangga batu menanjak',
    caption: 'Fig. 04 · Pagoda Kyoto — Ritme pengelolaan yang konsisten',
  },
  5: {
    src: scholarsImg,
    alt: 'Etsa tokoh cendekiawan sejarah bersama bola armilar dan buku',
    caption: 'Fig. 05 · Cendekiawan Klasik — Dedikasi seorang pengajar',
  },
};

export function loadRasterImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Deterministic lightweight tactile paper & cloth fiber grain overlay
 * painted directly onto the export Canvas so PNG downloads match live pages.
 */
export function drawCanvasPaperTexture(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  dark: boolean
): void {
  ctx.save();

  // Simple deterministic LCG so every export looks organically woven without random flicker
  let seed = dark ? 4219 : 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Fine archival fiber speckles
  const speckCount = dark ? 2200 : 2800;
  for (let i = 0; i < speckCount; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const size = rand() > 0.78 ? 2 : 1;
    const lightTone = rand() > 0.45;
    if (dark) {
      ctx.fillStyle = lightTone
        ? `rgba(229, 215, 175, ${(0.014 + rand() * 0.022).toFixed(3)})`
        : `rgba(0, 0, 0, ${(0.06 + rand() * 0.08).toFixed(3)})`;
    } else {
      ctx.fillStyle = lightTone
        ? `rgba(255, 255, 250, ${(0.12 + rand() * 0.14).toFixed(3)})`
        : `rgba(88, 76, 52, ${(0.02 + rand() * 0.032).toFixed(3)})`;
    }
    ctx.fillRect(x, y, size, size);
  }

  // Subtle horizontal cotton-rag / bookcloth weave fibers
  const fiberCount = dark ? 180 : 220;
  ctx.lineWidth = 1;
  for (let i = 0; i < fiberCount; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 18 + rand() * 54;
    if (dark) {
      ctx.strokeStyle = `rgba(220, 236, 184, ${(0.012 + rand() * 0.016).toFixed(3)})`;
    } else {
      ctx.strokeStyle = `rgba(116, 102, 74, ${(0.022 + rand() * 0.025).toFixed(3)})`;
    }
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rand() - 0.5) * 1.4);
    ctx.stroke();
  }

  // Soft edge paper vignette
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.34, W * 0.5, H * 0.5, H * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, dark ? 'rgba(0,0,0,0.34)' : 'rgba(92,82,58,0.10)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  ctx.restore();
}
