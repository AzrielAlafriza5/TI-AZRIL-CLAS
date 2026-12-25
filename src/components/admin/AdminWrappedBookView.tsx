import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUp,
  Award,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { wrappedAudio } from '../../lib/wrappedAudio.ts';
import {
  ADMIN_WRAPPED_SLIDE_TITLES,
  buildAdminWrappedSlideFileName,
  renderAdminWrappedSlideDataUrl,
} from '../../lib/adminWrappedExport.ts';
import { ADMIN_WRAPPED_MEDAL_TIERS_TOP_DOWN } from '../../lib/wrappedMedals.ts';
import { triggerImageDownload } from '../../lib/wrappedExport.ts';
import {
  ADMIN_WRAPPED_CHAPTER_PLATES,
  WRAPPED_COVER_PLATE,
} from '../../lib/wrappedPlates.ts';
import {
  FamiliarAnimalArtwork,
  TitleStampArtwork,
} from '../student/WrappedTitleArtwork.tsx';
import type { AdminWrappedSnapshotData } from '../../types/index.ts';

const ADMIN_CONFETTI_PIECES = [
  { left: '6%', color: '#E5C15E', delay: '0.62s', duration: '2.1s', drift: '18px', size: '6px' },
  { left: '15%', color: '#B5D45D', delay: '0.70s', duration: '2.35s', drift: '-14px', size: '5px' },
  { left: '24%', color: '#FFF3C8', delay: '0.66s', duration: '2.0s', drift: '22px', size: '7px' },
  { left: '34%', color: '#DCECB8', delay: '0.78s', duration: '2.4s', drift: '-20px', size: '6px' },
  { left: '43%', color: '#E5C15E', delay: '0.64s', duration: '2.2s', drift: '12px', size: '5px' },
  { left: '52%', color: '#B5D45D', delay: '0.74s', duration: '2.5s', drift: '-16px', size: '7px' },
  { left: '61%', color: '#FFF3C8', delay: '0.68s', duration: '2.15s', drift: '20px', size: '6px' },
  { left: '70%', color: '#D4A437', delay: '0.80s', duration: '2.3s', drift: '-22px', size: '6px' },
  { left: '79%', color: '#DCECB8', delay: '0.65s', duration: '2.45s', drift: '15px', size: '5px' },
  { left: '88%', color: '#E5C15E', delay: '0.76s', duration: '2.1s', drift: '-18px', size: '7px' },
  { left: '94%', color: '#FFF3C8', delay: '0.84s', duration: '2.25s', drift: '-16px', size: '6px' },
];

interface AdminWrappedBookViewProps {
  open: boolean;
  snapshot: AdminWrappedSnapshotData | null;
  onClose: () => void;
  onToast?: (type: 'success' | 'error', text: string) => void;
}

export function AdminWrappedBookView({
  open,
  snapshot,
  onClose,
  onToast,
}: AdminWrappedBookViewProps) {
  const totalSlides = ADMIN_WRAPPED_SLIDE_TITLES.length;
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [flipKey, setFlipKey] = useState(0);
  const [isFlipping, setIsFlipping] = useState(false);
  const [muted, setMuted] = useState(false);
  const [downloadingIndex, setDownloadingIndex] = useState<number | null>(null);
  const [downloadedIndices, setDownloadedIndices] = useState<number[]>([]);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);

  useEffect(() => {
    if (!open || !snapshot) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    setSlideIndex(0);
    setDirection('next');
    setFlipKey((k) => k + 1);
    setDownloadedIndices([]);
    setHasReachedEnd(false);
    setSecondsLeft(5);
    setMuted(wrappedAudio.getMuted());
    wrappedAudio.startMusic();

    return () => {
      document.body.style.overflow = prevOverflow;
      wrappedAudio.stopMusic();
    };
  }, [open, snapshot]);

  useEffect(() => {
    if (!open || !snapshot) return;
    if (slideIndex >= totalSlides - 1) {
      setHasReachedEnd(true);
      setSecondsLeft(0);
      return;
    }
    if (hasReachedEnd) {
      setSecondsLeft(0);
      return;
    }
    setSecondsLeft(5);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, snapshot, slideIndex, totalSlides, hasReachedEnd]);

  const goToSlide = useCallback(
    (nextIndex: number) => {
      if (!snapshot) return;
      const clamped = Math.max(0, Math.min(totalSlides - 1, nextIndex));
      if (clamped === slideIndex) return;
      if (!hasReachedEnd && clamped > slideIndex && secondsLeft > 0) return;

      const dir: 'next' | 'prev' = clamped > slideIndex ? 'next' : 'prev';
      setDirection(dir);
      setIsFlipping(true);
      setSlideIndex(clamped);
      setFlipKey((k) => k + 1);
      wrappedAudio.playPageFlip(dir);

      if (clamped === totalSlides - 2) {
        window.setTimeout(() => {
          wrappedAudio.playCheerAndApplause();
        }, 280);
      }

      if (clamped === totalSlides - 1) {
        window.setTimeout(() => {
          wrappedAudio.playStampImpact();
        }, 320);
        window.setTimeout(() => {
          wrappedAudio.playFinalFanfare();
        }, 720);
        window.setTimeout(() => {
          wrappedAudio.playCheerAndApplause();
        }, 820);
      }

      window.setTimeout(() => {
        setIsFlipping(false);
      }, 480);
    },
    [slideIndex, snapshot, totalSlides, secondsLeft, hasReachedEnd]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        wrappedAudio.stopMusic();
        onClose();
      } else if (e.key === 'ArrowRight') {
        goToSlide(slideIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        goToSlide(slideIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, slideIndex, goToSlide, onClose]);

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    wrappedAudio.setMuted(nextMuted);
  };

  const handleDownloadSlide = async (idx: number) => {
    if (!snapshot) return;
    setDownloadingIndex(idx);
    try {
      const dataUrl = await renderAdminWrappedSlideDataUrl(snapshot, idx);
      const fileName = buildAdminWrappedSlideFileName(snapshot, idx);
      triggerImageDownload(dataUrl, fileName);
      setDownloadedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
      wrappedAudio.playDownloadChime();
      onToast?.(
        'success',
        `Lembar ${idx + 1} (${ADMIN_WRAPPED_SLIDE_TITLES[idx]}) berhasil diunduh.`
      );
    } catch (err: any) {
      onToast?.('error', err?.message || 'Gagal menyiapkan gambar lembar.');
    } finally {
      setDownloadingIndex(null);
    }
  };

  const handleDownloadAll = async () => {
    if (!snapshot || downloadingAll) return;
    setDownloadingAll(true);
    try {
      for (let i = 0; i < totalSlides; i++) {
        setDownloadingIndex(i);
        const dataUrl = await renderAdminWrappedSlideDataUrl(snapshot, i);
        const fileName = buildAdminWrappedSlideFileName(snapshot, i);
        triggerImageDownload(dataUrl, fileName);
        setDownloadedIndices((prev) => (prev.includes(i) ? prev : [...prev, i]));
        await new Promise((r) => window.setTimeout(r, 260));
      }
      wrappedAudio.playDownloadChime();
      onToast?.('success', `Semua ${totalSlides} lembar Wrapped Admin berhasil diunduh.`);
    } catch (err: any) {
      onToast?.('error', err?.message || 'Gagal mengunduh seluruh lembar.');
    } finally {
      setDownloadingIndex(null);
      setDownloadingAll(false);
    }
  };

  if (!open || !snapshot) return null;

  const isDarkPage = slideIndex === 0 || slideIndex === totalSlides - 1;
  const isFirst = slideIndex === 0;
  const isLast = slideIndex === totalSlides - 1;

  const viewNode = (
    <div
      className="fixed inset-0 z-[105] flex flex-col bg-[#101210] text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Buku Wrapped Admin ${snapshot.editionTitle}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(229,193,94,0.14),transparent_58%),radial-gradient(ellipse_at_bottom_right,rgba(62,123,39,0.16),transparent_55%)]"
      />

      {/* Top Controls Bar */}
      <header className="relative z-20 shrink-0 px-4 tablet:px-8 h-16 flex items-center justify-between gap-4 border-b border-white/10">
        <div className="min-w-0 flex items-center gap-3">
          <BookOpen className="w-5 h-5 text-[#E5C15E] shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {snapshot.editionTitle} · Edisi Admin
            </div>
            <div className="text-[11px] text-[#DCECB8]/75 tabular-nums truncate">
              Lembar {slideIndex + 1} dari {totalSlides} · {ADMIN_WRAPPED_SLIDE_TITLES[slideIndex]}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="h-11 px-3.5 rounded-full bg-[#232822] hover:bg-[#2F362E] border border-white/10 text-[#DCECB8] flex items-center gap-2 text-xs font-display font-semibold transition-colors cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#DCECB8]/70" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#E5C15E]" />
            )}
            <span className="hidden tablet:inline">{muted ? 'Suara Mati' : 'Musik Aktif'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              wrappedAudio.stopMusic();
              onClose();
            }}
            aria-label="Tutup buku Wrapped Admin"
            className="w-11 h-11 rounded-full bg-[#232822] hover:bg-[#D13447] border border-white/10 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Book Stage */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-3 py-4 tablet:px-8 tablet:py-6 overflow-y-auto">
        <div className="w-full max-w-[680px] relative my-auto">
          <div
            aria-hidden="true"
            className="hidden tablet:block absolute inset-y-3 -left-2.5 right-3 rounded-[28px] bg-[#1D221C] border border-white/10 shadow-2xl"
          />
          <div
            aria-hidden="true"
            className="hidden tablet:block absolute inset-y-2 -right-2.5 left-3 rounded-[28px] bg-[#232822] border border-[#E5C15E]/25 shadow-xl"
          />

          {isFlipping && (
            <div
              key={`admin-leaf-${flipKey}`}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-[28px] z-30 border border-[#E5C15E]/35 bg-gradient-to-r from-[#232822] via-[#171A17] to-[#232822] ${
                direction === 'next' ? 'animate-leaf-next' : 'animate-leaf-prev'
              }`}
            />
          )}

          <article
            key={`admin-page-${flipKey}`}
            className={`relative z-20 rounded-[24px] tablet:rounded-[28px] overflow-hidden border min-h-[480px] tablet:min-h-[560px] flex flex-col justify-between p-6 tablet:p-10 wrapped-paper-dark text-white border-[#E5C15E]/35 ${
              direction === 'next' ? 'animate-page-turn-next' : 'animate-page-turn-prev'
            }`}
          >
            {isDarkPage && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-56 overflow-hidden opacity-25"
              >
                <img
                  src={WRAPPED_COVER_PLATE.src}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-bottom"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#171A17]/30 via-[#171A17]/55 to-[#171A17]" />
              </div>
            )}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-black/50 to-transparent"
            />

            {/* Top Editorial Meta Line */}
            <div className="relative flex items-center justify-between gap-3 pb-4 border-b border-[#DCECB8]/15 text-[11px] font-display font-semibold tracking-wider uppercase text-[#E5C15E]">
              <span className="truncate">
                {slideIndex === 0
                  ? 'IT AZRIL CLAS · Edisi Pengajar'
                  : slideIndex === totalSlides - 1
                    ? 'Penutup · Gelar Pengajar Semester Ini'
                    : `Bab 0${slideIndex} · ${ADMIN_WRAPPED_SLIDE_TITLES[slideIndex]}`}
              </span>
              <span className="tabular-nums shrink-0 text-[#DCECB8]/70">
                {slideIndex + 1} / {totalSlides}
              </span>
            </div>

            {/* Body */}
            <div className="relative flex-1 py-6 tablet:py-8 flex flex-col justify-center">
              {ADMIN_WRAPPED_CHAPTER_PLATES[slideIndex] && (
                <figure className="mb-5 animate-wrapped-text wrapped-delay-1">
                  <div className="relative overflow-hidden rounded-2xl border border-[#E5C15E]/35 bg-[#EDE7D9] aspect-[16/7] shadow-[inset_0_0_24px_rgba(0,0,0,0.12)]">
                    <img
                      src={ADMIN_WRAPPED_CHAPTER_PLATES[slideIndex].src}
                      alt={ADMIN_WRAPPED_CHAPTER_PLATES[slideIndex].alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover mix-blend-multiply opacity-95"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171A17]/20 via-transparent to-transparent"
                    />
                  </div>
                  <figcaption className="font-book italic text-[11px] text-[#DCECB8]/75 mt-1.5 text-right">
                    {ADMIN_WRAPPED_CHAPTER_PLATES[slideIndex].caption}
                  </figcaption>
                </figure>
              )}

              {slideIndex === 0 && (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <div className="text-xs font-display font-semibold text-[#E5C15E] tracking-wide animate-wrapped-text wrapped-delay-1">
                      {snapshot.periodLabel}
                    </div>
                    <h1 className="font-book text-3xl tablet:text-[42px] font-bold leading-[1.1] tracking-tight text-white [text-wrap:balance] animate-wrapped-text wrapped-delay-2">
                      {snapshot.editionTitle}
                    </h1>
                    <div className="w-16 h-1 bg-[#E5C15E] rounded-full animate-wrapped-text wrapped-delay-3" />
                    <div className="space-y-0.5 pt-0.5 animate-wrapped-text wrapped-delay-3">
                      <div className="text-xs text-[#DCECB8]/75">
                        Edisi Khusus Pengajar &amp; Administrator
                      </div>
                      <div className="font-display text-xl tablet:text-2xl font-bold text-white leading-snug">
                        {snapshot.admin.fullName}
                      </div>
                      <div className="text-xs text-[#DCECB8]/80 tabular-nums">
                        {snapshot.overview.totalPrograms} Program Studi ·{' '}
                        {snapshot.overview.totalClasses} Kelas · {snapshot.overview.totalStudents}{' '}
                        Mahasiswa
                      </div>
                    </div>
                  </div>

                  {/* Showcase: All 5 Distinct Admin Medals & Educator Familiar Animals (#1 Top to #5 Base) */}
                  <div className="rounded-2xl bg-[#20251F]/95 border border-[#E5C15E]/30 p-3.5 tablet:p-4 space-y-2.5 animate-wrapped-text wrapped-delay-4">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/10">
                      <div className="min-w-0">
                        <div className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-[#E5C15E]">
                          Medali &amp; Familiar Khusus Pengajar
                        </div>
                        <p className="text-[11px] text-[#DCECB8]/75 mt-0.5 leading-snug">
                          Eksklusif untuk admin &amp; pengajar — berbeda dari medali mahasiswa. Diurutkan dari #1 paling atas hingga #5.
                        </p>
                      </div>
                      <div className="shrink-0 flex items-center gap-1 text-[10px] font-display font-semibold text-[#E5C15E] uppercase tracking-wider pt-0.5">
                        <ArrowUp className="w-3 h-3" />
                        <span>#1 Atas</span>
                      </div>
                    </div>

                    <ol className="space-y-1.5" aria-label="Urutan familiar hewan khusus pengajar dari nomor 1 sampai 5">
                      {ADMIN_WRAPPED_MEDAL_TIERS_TOP_DOWN.map((medal) => {
                        const isTop = medal.tier === 1;
                        const isBottom = medal.tier === 5;
                        return (
                          <li
                            key={medal.id}
                            className={`flex items-center gap-3 px-2.5 py-1.5 rounded-xl border ${
                              isTop
                                ? 'bg-[#2C2416]/85 border-[#E5C15E]/45'
                                : 'bg-[#171B16]/75 border-white/5'
                            }`}
                          >
                            <div
                              className={`w-6 text-center font-display text-xs font-extrabold tabular-nums shrink-0 ${
                                isTop
                                  ? 'text-[#E5C15E]'
                                  : isBottom
                                    ? 'text-[#B5D45D]'
                                    : 'text-[#DCECB8]/75'
                              }`}
                            >
                              {medal.tier}
                            </div>

                            <TitleStampArtwork
                              titleId={medal.id}
                              topText={medal.stampTopText}
                              bottomText={medal.stampBottomText}
                              className="w-9 h-9 tablet:w-10 tablet:h-10 shrink-0"
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span
                                  className={`font-display text-xs tablet:text-[13px] font-bold truncate ${
                                    isTop ? 'text-[#FFF2C2]' : 'text-white'
                                  }`}
                                >
                                  {medal.familiarName}
                                </span>
                                <span
                                  className={`text-[10px] font-display font-semibold uppercase tracking-wider shrink-0 ${
                                    isTop
                                      ? 'text-[#E5C15E]'
                                      : isBottom
                                        ? 'text-[#B5D45D]'
                                        : 'text-[#DCECB8]/60'
                                  }`}
                                >
                                  {isTop ? 'Teratas' : isBottom ? 'Dasar' : `Urutan #${medal.tier}`}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#DCECB8]/80 leading-tight truncate">
                                {medal.name} · <span className="text-[#DCECB8]/60">{medal.familiarMeaning}</span>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>

                    <div className="pt-1 flex items-center justify-between gap-2 text-[10px] text-[#DCECB8]/65">
                      <span>▼ #5 Dasar (Penjaga Arah Kelas)</span>
                      <span className="text-[#E5C15E]/90 font-medium text-right">
                        Lihat medali pengajarmu di lembar terakhir
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {slideIndex === 1 && (
                <div className="space-y-6">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#FFF6D8] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.attendance.headline}
                  </h2>

                  <div className="flex items-baseline gap-4 flex-wrap animate-wrapped-text wrapped-delay-2">
                    <span className="font-display text-6xl tablet:text-7xl font-extrabold text-[#E5C15E] tabular-nums leading-none">
                      {snapshot.attendance.rate}%
                    </span>
                    <span className="text-sm text-[#DCECB8]/85 tabular-nums">
                      {snapshot.attendance.hadir.toLocaleString('id-ID')} dari{' '}
                      {snapshot.attendance.totalRecords.toLocaleString('id-ID')} catatan hadir
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums animate-wrapped-text wrapped-delay-3">
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Sesi Pertemuan</div>
                      <div className="font-display text-2xl font-bold text-white mt-1">
                        {snapshot.attendance.meetingsRecorded}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Jadwal Luring</div>
                      <div className="font-display text-2xl font-bold text-[#B5D45D] mt-1">
                        {snapshot.attendance.offlineSessionsCount}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Izin &amp; Sakit</div>
                      <div className="font-display text-2xl font-bold text-[#E5C15E] mt-1">
                        {snapshot.attendance.izin + snapshot.attendance.sakit}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium truncate">
                        {snapshot.attendance.topClassName
                          ? `Terajin: ${snapshot.attendance.topClassName}`
                          : 'Kelas Paling Rajin'}
                      </div>
                      <div className="font-display text-2xl font-bold text-[#B5D45D] mt-1">
                        {snapshot.attendance.topClassRate !== null
                          ? `${snapshot.attendance.topClassRate}%`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <p className="text-sm tablet:text-base text-[#F5FAEA]/85 leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.attendance.message}
                  </p>
                </div>
              )}

              {slideIndex === 2 && (
                <div className="space-y-6">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#FFF6D8] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.assignments.headline}
                  </h2>

                  <div className="flex items-baseline gap-4 flex-wrap animate-wrapped-text wrapped-delay-2">
                    <span className="font-display text-6xl tablet:text-7xl font-extrabold text-white tabular-nums leading-none">
                      {snapshot.assignments.gradingRate}%
                    </span>
                    <span className="text-sm text-[#DCECB8]/85 tabular-nums">
                      {snapshot.assignments.gradedSubmissions} dari{' '}
                      {snapshot.assignments.totalSubmissions} kiriman telah dinilai
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums animate-wrapped-text wrapped-delay-3">
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Tugas Diterbitkan</div>
                      <div className="font-display text-2xl font-bold text-white mt-1">
                        {snapshot.assignments.totalAssignments}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Rata-Rata Nilai</div>
                      <div className="font-display text-2xl font-bold text-[#B5D45D] mt-1">
                        {snapshot.assignments.avgScore !== null
                          ? snapshot.assignments.avgScore
                          : '—'}
                      </div>
                    </div>
                  </div>

                  {snapshot.assignments.popularAssignmentTitle && (
                    <div className="p-4 rounded-2xl bg-[#242C1F]/90 border border-[#E5C15E]/35">
                      <div className="text-[11px] font-display font-bold text-[#E5C15E] uppercase tracking-wider">
                        Tugas Paling Banyak Dikumpulkan
                      </div>
                      <div className="font-display text-sm tablet:text-base font-bold text-white mt-1">
                        {snapshot.assignments.popularAssignmentTitle} (
                        {snapshot.assignments.popularAssignmentCount} kiriman)
                      </div>
                    </div>
                  )}

                  <p className="text-sm tablet:text-base text-[#F5FAEA]/85 leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.assignments.message}
                  </p>
                </div>
              )}

              {slideIndex === 3 && (
                <div className="space-y-5">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#FFF6D8] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.engagement.headline}
                  </h2>

                  <div className="flex items-baseline gap-4 flex-wrap animate-wrapped-text wrapped-delay-2">
                    <span className="font-display text-5xl tablet:text-6xl font-extrabold text-[#E5C15E] tabular-nums leading-none">
                      {snapshot.engagement.totalPointsAwarded.toLocaleString('id-ID')}
                    </span>
                    <span className="text-sm text-[#DCECB8]/85">
                      Total Poin Akademik yang Disalurkan
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums">
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Materi Terbit</div>
                      <div className="font-display text-2xl font-bold text-white mt-1">
                        {snapshot.engagement.totalMaterials}
                        <span className="text-xs font-medium text-[#DCECB8]/60 ml-1.5">
                          ({snapshot.engagement.materialsCompleted} selesai)
                        </span>
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium truncate">
                        {snapshot.engagement.topStudentName
                          ? `Top 1: ${snapshot.engagement.topStudentName}`
                          : 'Puncak Klasemen'}
                      </div>
                      <div className="font-display text-2xl font-bold text-[#B5D45D] mt-1">
                        {snapshot.engagement.topStudentPoints > 0
                          ? `${snapshot.engagement.topStudentPoints.toLocaleString('id-ID')} pts`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-white/10 border-t border-b border-white/10 text-xs tablet:text-sm animate-wrapped-text wrapped-delay-3">
                    {[
                      { label: 'Absensi & Kehadiran', val: snapshot.engagement.pointsFromAttendance },
                      { label: 'Tugas & Penilaian', val: snapshot.engagement.pointsFromAssignments },
                      { label: 'Keaktifan Diskusi & Tanya Jawab', val: snapshot.engagement.pointsFromActivity },
                      { label: 'Bonus & Penyesuaian', val: snapshot.engagement.pointsFromBonus },
                    ].map((row) => (
                      <div key={row.label} className="py-2.5 flex items-center justify-between">
                        <span className="text-[#DCECB8]/85">{row.label}</span>
                        <span className="font-display font-bold text-[#B5D45D] tabular-nums">
                          {row.val >= 0 ? '+' : ''}
                          {row.val.toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-sm text-[#F5FAEA]/85 leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.engagement.message}
                  </p>
                </div>
              )}

              {slideIndex === 4 && (
                <div className="space-y-5">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#FFF6D8] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.operations.headline}
                  </h2>

                  <div className="p-5 rounded-2xl bg-[#232822]/95 border border-[#E5C15E]/30 text-white space-y-2 animate-wrapped-text wrapped-delay-2">
                    <div className="text-xs font-display font-bold text-[#E5C15E] uppercase tracking-wider">
                      Sebaran Status Mahasiswa
                    </div>
                    <div className="grid grid-cols-3 gap-3 tabular-nums pt-1">
                      <div>
                        <div className="font-display text-2xl font-bold text-[#B5D45D]">
                          {snapshot.overview.statusHijau}
                        </div>
                        <div className="text-[11px] text-[#DCECB8]/80">Lulus (Hijau)</div>
                      </div>
                      <div>
                        <div className="font-display text-2xl font-bold text-white">
                          {snapshot.overview.statusNetral}
                        </div>
                        <div className="text-[11px] text-[#DCECB8]/80">Aktif (Netral)</div>
                      </div>
                      <div>
                        <div className="font-display text-2xl font-bold text-[#F28B96]">
                          {snapshot.overview.statusMerah}
                        </div>
                        <div className="text-[11px] text-[#DCECB8]/80">AFK (Merah)</div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums">
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Edisi Wrapped</div>
                      <div className="font-display text-2xl font-bold text-white mt-1">
                        {snapshot.operations.wrappedEditionsPublished}
                        <span className="text-xs font-medium text-[#DCECB8]/60 ml-1.5">
                          ({snapshot.operations.wrappedTotalOpened} dibuka)
                        </span>
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Impor Excel</div>
                      <div className="font-display text-2xl font-bold text-[#B5D45D] mt-1">
                        {snapshot.operations.excelImportsCount}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Hari Aktif Mahasiswa</div>
                      <div className="font-display text-2xl font-bold text-[#E5C15E] mt-1">
                        {snapshot.operations.totalLoginDays.toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#232822]/90 border border-white/10">
                      <div className="text-xs text-[#DCECB8]/70 font-medium">Aksi Pengelolaan</div>
                      <div className="font-display text-2xl font-bold text-white mt-1">
                        {snapshot.operations.auditActionsCount.toLocaleString('id-ID')}
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[#F5FAEA]/85 leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.operations.message}
                  </p>
                </div>
              )}

              {slideIndex === 5 && (
                <div className="space-y-5">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#FFF6D8] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    Sorotan Perjalanan Mengajarmu
                  </h2>

                  <div className="space-y-3">
                    {snapshot.honors.map((honor, idx) => (
                      <div
                        key={honor.id}
                        className={`p-4 rounded-2xl bg-[#232822]/90 border border-[#E5C15E]/25 flex items-start justify-between gap-4 animate-wrapped-text wrapped-delay-${Math.min(idx + 2, 6)}`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#E5C15E]/15 text-[#E5C15E] flex items-center justify-center shrink-0 mt-0.5">
                            <Award className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-sm tablet:text-base font-bold text-white">
                              {honor.title}
                            </div>
                            <p className="text-xs tablet:text-sm text-[#DCECB8]/80 mt-0.5 leading-relaxed">
                              {honor.description}
                            </p>
                          </div>
                        </div>
                        <span className="font-display text-xs font-bold text-[#B5D45D] tabular-nums whitespace-nowrap shrink-0 pt-1">
                          {honor.metric}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {slideIndex === 6 && (
                <div className="relative space-y-5 overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 -top-6 h-[360px] overflow-hidden z-10"
                  >
                    {ADMIN_CONFETTI_PIECES.map((p, idx) => (
                      <span
                        key={`${flipKey}-acf-${idx}`}
                        className="animate-confetti-fall absolute top-0 rounded-[2px]"
                        style={
                          {
                            left: p.left,
                            width: p.size,
                            height: `calc(${p.size} * 1.6)`,
                            backgroundColor: p.color,
                            animationDelay: p.delay,
                            animationDuration: p.duration,
                            '--confetti-drift': p.drift,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>

                  <div className="relative z-20 text-center space-y-1.5">
                    <div className="text-[11px] font-display font-bold tracking-[0.18em] uppercase text-[#E5C15E] animate-wrapped-text wrapped-delay-1">
                      Gelar Pengajar Semester Ini
                    </div>
                    <div className="text-sm tablet:text-base font-display font-semibold text-[#DCECB8] animate-wrapped-text wrapped-delay-2">
                      {snapshot.admin.fullName}
                    </div>
                    <h2 className="font-book text-3xl tablet:text-[42px] font-bold text-[#FFF6D8] leading-[1.1] tracking-tight [text-wrap:balance] pt-0.5 animate-wrapped-text wrapped-delay-3">
                      {snapshot.semesterTitle.name}
                    </h2>
                    <div className="mx-auto w-16 h-0.5 bg-[#E5C15E]/80 rounded-full mt-2 animate-wrapped-text wrapped-delay-3" />
                  </div>

                  <div className="relative z-20 rounded-2xl bg-[#232822]/90 border border-[#E5C15E]/30 px-4 py-5 tablet:px-6 tablet:py-6 flex flex-col tablet:flex-row items-center justify-center gap-5 tablet:gap-7">
                    <div className="shrink-0 animate-stamp-slam">
                      <TitleStampArtwork
                        titleId={snapshot.semesterTitle.id}
                        topText={snapshot.semesterTitle.stampTopText}
                        bottomText={snapshot.semesterTitle.stampBottomText}
                        className="w-32 h-32 tablet:w-36 tablet:h-36 drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
                      />
                    </div>

                    <div
                      aria-hidden="true"
                      className="hidden tablet:block w-px h-28 bg-[#E5C15E]/20 shrink-0"
                    />

                    <div className="flex flex-col items-center text-center animate-familiar-reveal min-w-0">
                      <FamiliarAnimalArtwork
                        titleId={snapshot.semesterTitle.id}
                        familiarName={snapshot.semesterTitle.familiarName}
                        className="w-36 h-28 tablet:w-44 tablet:h-32"
                      />
                      <div className="font-book text-base tablet:text-lg font-bold text-white mt-1">
                        Familiar: {snapshot.semesterTitle.familiarName}
                      </div>
                      <div className="text-xs text-[#DCECB8]/85 mt-0.5 max-w-[230px] leading-snug">
                        {snapshot.semesterTitle.familiarMeaning}
                      </div>
                    </div>
                  </div>

                  <div className="relative z-20 space-y-2.5 text-center px-1 tablet:px-3">
                    <div className="text-[11px] font-display font-bold tracking-wider uppercase text-[#B5D45D] animate-wrapped-text wrapped-delay-5">
                      {snapshot.semesterTitle.highlightMetric}
                    </div>
                    <p className="text-xs tablet:text-sm text-[#F5FAEA]/95 leading-relaxed animate-wrapped-text wrapped-delay-6">
                      {snapshot.semesterTitle.reasonText}
                    </p>
                    <p className="font-book italic text-xs tablet:text-sm text-[#EBD284] leading-relaxed pt-0.5 animate-wrapped-text wrapped-delay-7">
                      “{snapshot.semesterTitle.encouragement}”
                    </p>
                  </div>

                  {/* Per-Sheet Download Studio */}
                  <div className="relative z-20 pt-3 border-t border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          Unduh Wrapped Admin Per Lembar (PNG)
                        </div>
                        <div className="text-[11px] text-[#DCECB8]/70">
                          Simpan setiap lembar sebagai gambar beresolusi tinggi (1080 × 1350).
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={downloadingAll}
                        onClick={handleDownloadAll}
                        className="font-display px-4 py-2 rounded-full bg-[#B5D45D] hover:bg-[#C5E370] text-[#171A17] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {downloadingAll ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{downloadingAll ? 'Mengunduh...' : 'Unduh Semua'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 tablet:grid-cols-2 gap-2">
                      {ADMIN_WRAPPED_SLIDE_TITLES.map((title, idx) => {
                        const isDone = downloadedIndices.includes(idx);
                        const isBusy = downloadingIndex === idx;
                        return (
                          <button
                            key={title}
                            type="button"
                            disabled={isBusy || downloadingAll}
                            onClick={() => handleDownloadSlide(idx)}
                            className="px-3.5 py-2.5 rounded-xl bg-[#232822] hover:bg-[#2F362E] border border-white/10 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <div className="min-w-0">
                              <div className="text-[10px] font-display font-semibold text-[#E5C15E] tabular-nums">
                                Lembar {idx + 1}
                              </div>
                              <div className="text-xs font-semibold text-white truncate">
                                {title}
                              </div>
                            </div>
                            <span className="shrink-0 text-[#DCECB8]">
                              {isBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin text-[#B5D45D]" />
                              ) : isDone ? (
                                <Check className="w-4 h-4 text-[#B5D45D]" />
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="relative pt-4 border-t border-[#DCECB8]/15 flex items-center justify-between gap-3 text-[11px] text-[#DCECB8]/65">
              <span className="truncate">{snapshot.admin.fullName}</span>
              <span className="tabular-nums shrink-0">Administrator · IT AZRIL CLAS</span>
            </div>
          </article>
        </div>
      </main>

      {/* Bottom Navigation */}
      <footer className="relative z-20 shrink-0 px-4 tablet:px-8 py-4 border-t border-white/10 bg-[#101210]/95">
        {!isLast && !hasReachedEnd && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-white/10 overflow-hidden"
          >
            <div
              key={`admin-timer-${flipKey}`}
              className="h-full bg-[#E5C15E] animate-wrapped-timer-bar"
            />
          </div>
        )}
        <div className="max-w-[680px] mx-auto flex flex-col gap-3">
          <div
            className="flex items-center justify-center gap-2"
            role="tablist"
            aria-label="Pilih lembar Wrapped Admin"
          >
            {ADMIN_WRAPPED_SLIDE_TITLES.map((title, idx) => {
              const lockedForward = !hasReachedEnd && idx > slideIndex && secondsLeft > 0;
              return (
                <button
                  key={title}
                  type="button"
                  role="tab"
                  disabled={lockedForward}
                  aria-selected={slideIndex === idx}
                  aria-label={`Buka lembar ${idx + 1}: ${title}`}
                  onClick={() => goToSlide(idx)}
                  className={`h-2 rounded-full transition-all ${
                    lockedForward ? 'cursor-not-allowed opacity-35' : 'cursor-pointer'
                  } ${
                    slideIndex === idx
                      ? 'w-7 bg-[#E5C15E]'
                      : 'w-2 bg-white/25 hover:bg-white/45'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => goToSlide(slideIndex - 1)}
              className="h-11 px-4 tablet:px-5 rounded-full bg-[#232822] hover:bg-[#2F362E] border border-white/10 text-white text-xs tablet:text-sm font-display font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={() => goToSlide(0)}
                className="h-11 px-5 tablet:px-6 rounded-full bg-[#E5C15E] hover:bg-[#F0CF72] text-[#171A17] text-xs tablet:text-sm font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Baca dari Awal</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={secondsLeft > 0}
                onClick={() => goToSlide(slideIndex + 1)}
                className="h-11 px-5 tablet:px-6 rounded-full bg-[#E5C15E] hover:bg-[#F0CF72] text-[#171A17] text-xs tablet:text-sm font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap tabular-nums"
              >
                <span>
                  {secondsLeft > 0
                    ? `Tunggu ${secondsLeft}d...`
                    : isFirst
                      ? 'Buka Lembaran'
                      : 'Lembar Selanjutnya'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(viewNode, document.body) : viewNode;
}
