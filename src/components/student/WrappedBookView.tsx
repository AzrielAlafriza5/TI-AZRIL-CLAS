import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Download,
  BookOpen,
  Award,
  Trophy,
  Check,
  Loader2,
  RotateCcw,
  Heart,
  ArrowUp,
} from 'lucide-react';
import { wrappedAudio } from '../../lib/wrappedAudio.ts';
import {
  WRAPPED_SLIDE_TITLES,
  buildWrappedSlideFileName,
  renderWrappedSlideDataUrl,
  resolveWrappedSemesterTitle,
  triggerImageDownload,
} from '../../lib/wrappedExport.ts';
import {
  WRAPPED_MEDAL_TIERS_TOP_DOWN,
  resolvePersonalPrayer,
} from '../../lib/wrappedMedals.ts';
import {
  WRAPPED_CHAPTER_PLATES,
  WRAPPED_COVER_PLATE,
} from '../../lib/wrappedPlates.ts';
import {
  FamiliarAnimalArtwork,
  TitleStampArtwork,
} from './WrappedTitleArtwork.tsx';
import type { WrappedSnapshotData } from '../../types/index.ts';

const LIGHT_CONFETTI_PIECES = [
  { left: '6%', color: '#E5C15E', delay: '0.62s', duration: '2.1s', drift: '18px', size: '6px' },
  { left: '14%', color: '#B5D45D', delay: '0.70s', duration: '2.35s', drift: '-14px', size: '5px' },
  { left: '22%', color: '#FFF3C8', delay: '0.66s', duration: '2.0s', drift: '22px', size: '7px' },
  { left: '31%', color: '#DCECB8', delay: '0.78s', duration: '2.4s', drift: '-20px', size: '6px' },
  { left: '39%', color: '#E5C15E', delay: '0.64s', duration: '2.2s', drift: '12px', size: '5px' },
  { left: '47%', color: '#B5D45D', delay: '0.74s', duration: '2.5s', drift: '-16px', size: '7px' },
  { left: '55%', color: '#FFF3C8', delay: '0.68s', duration: '2.15s', drift: '20px', size: '6px' },
  { left: '63%', color: '#D4A437', delay: '0.80s', duration: '2.3s', drift: '-22px', size: '6px' },
  { left: '72%', color: '#DCECB8', delay: '0.65s', duration: '2.45s', drift: '15px', size: '5px' },
  { left: '80%', color: '#E5C15E', delay: '0.76s', duration: '2.1s', drift: '-18px', size: '7px' },
  { left: '88%', color: '#B5D45D', delay: '0.72s', duration: '2.35s', drift: '14px', size: '5px' },
  { left: '94%', color: '#FFF3C8', delay: '0.84s', duration: '2.25s', drift: '-16px', size: '6px' },
];

interface WrappedBookViewProps {
  open: boolean;
  snapshot: WrappedSnapshotData | null;
  onClose: () => void;
  onToast?: (type: 'success' | 'error', text: string) => void;
  isPreview?: boolean;
}

export function WrappedBookView({
  open,
  snapshot,
  onClose,
  onToast,
  isPreview = false,
}: WrappedBookViewProps) {
  const totalSlides = WRAPPED_SLIDE_TITLES.length;
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [flipKey, setFlipKey] = useState(0);
  const [isFlipping, setIsFlipping] = useState(false);
  const [muted, setMuted] = useState(false);
  const [downloadingIndex, setDownloadingIndex] = useState<number | null>(null);
  const [downloadedIndices, setDownloadedIndices] = useState<number[]>([]);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(5);

  // Start background music & lock body scroll when opened
  useEffect(() => {
    if (!open || !snapshot) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    setSlideIndex(0);
    setDirection('next');
    setFlipKey((k) => k + 1);
    setDownloadedIndices([]);
    setSecondsLeft(5);
    setMuted(wrappedAudio.getMuted());
    wrappedAudio.startMusic();

    return () => {
      document.body.style.overflow = prevOverflow;
      wrappedAudio.stopMusic();
    };
  }, [open, snapshot]);

  // 5-second reading countdown before allowing advancing to the next sheet
  useEffect(() => {
    if (!open || !snapshot) return;
    if (slideIndex >= totalSlides - 1) {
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
  }, [open, snapshot, slideIndex, totalSlides]);

  const goToSlide = useCallback(
    (nextIndex: number) => {
      if (!snapshot) return;
      const clamped = Math.max(0, Math.min(totalSlides - 1, nextIndex));
      if (clamped === slideIndex) return;
      // Lock moving forward until 5-second countdown completes on the current sheet
      if (clamped > slideIndex && secondsLeft > 0) return;

      const dir: 'next' | 'prev' = clamped > slideIndex ? 'next' : 'prev';
      setDirection(dir);
      setIsFlipping(true);
      setSlideIndex(clamped);
      setFlipKey((k) => k + 1);
      wrappedAudio.playPageFlip(dir);

      if (clamped === totalSlides - 2) {
        // Proud honors slide — warm crowd cheer & applause
        window.setTimeout(() => {
          wrappedAudio.playCheerAndApplause();
        }, 280);
      }

      if (clamped === totalSlides - 1) {
        // Trigger stamp slam SFX synchronized with stamp impact keyframe (~320ms)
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
    [slideIndex, snapshot, totalSlides, secondsLeft]
  );

  // Keyboard navigation (ArrowLeft / ArrowRight / Escape)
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
      const dataUrl = await renderWrappedSlideDataUrl(snapshot, idx);
      const fileName = buildWrappedSlideFileName(snapshot, idx);
      triggerImageDownload(dataUrl, fileName);
      setDownloadedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
      wrappedAudio.playDownloadChime();
      onToast?.('success', `Lembar ${idx + 1} (${WRAPPED_SLIDE_TITLES[idx]}) berhasil diunduh.`);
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
        const dataUrl = await renderWrappedSlideDataUrl(snapshot, i);
        const fileName = buildWrappedSlideFileName(snapshot, i);
        triggerImageDownload(dataUrl, fileName);
        setDownloadedIndices((prev) => (prev.includes(i) ? prev : [...prev, i]));
        await new Promise((r) => window.setTimeout(r, 260));
      }
      wrappedAudio.playDownloadChime();
      onToast?.('success', `Semua ${totalSlides} lembar Wrapped berhasil diunduh.`);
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
      className="fixed inset-0 z-[100] flex flex-col bg-[#101210] text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Buku Wrapped ${snapshot.editionTitle}`}
    >
      {/* Subtle warm editorial reading room ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(181,212,93,0.14),transparent_60%),radial-gradient(ellipse_at_bottom_right,rgba(62,123,39,0.16),transparent_55%)]"
      />

      {/* Top Controls Bar */}
      <header className="relative z-20 shrink-0 px-4 tablet:px-8 h-16 flex items-center justify-between gap-4 border-b border-white/10">
        <div className="min-w-0 flex items-center gap-3">
          <BookOpen className="w-5 h-5 text-[#B5D45D] shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {snapshot.editionTitle}
              {isPreview ? ' (Pratinjau Admin)' : ''}
            </div>
            <div className="text-[11px] text-[#DCECB8]/75 tabular-nums truncate">
              Lembar {slideIndex + 1} dari {totalSlides} · {WRAPPED_SLIDE_TITLES[slideIndex]}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? 'Nyalakan musik & efek suara' : 'Bisukan musik & efek suara'}
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="h-11 px-3.5 rounded-full bg-[#232822] hover:bg-[#2F362E] border border-white/10 text-[#DCECB8] flex items-center gap-2 text-xs font-display font-semibold transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#DCECB8]/70" /> : <Volume2 className="w-4 h-4 text-[#B5D45D]" />}
            <span className="hidden tablet:inline">{muted ? 'Suara Mati' : 'Musik Aktif'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              wrappedAudio.stopMusic();
              onClose();
            }}
            aria-label="Tutup buku Wrapped"
            className="w-11 h-11 rounded-full bg-[#232822] hover:bg-[#D13447] border border-white/10 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Book Stage */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-3 py-4 tablet:px-8 tablet:py-6 overflow-y-auto">
        <div className="w-full max-w-[680px] relative my-auto">
          {/* Decorative stacked book thickness behind active page */}
          <div
            aria-hidden="true"
            className="hidden tablet:block absolute inset-y-3 -left-2.5 right-3 rounded-[28px] bg-[#1E231D] border border-white/10 shadow-2xl"
          />
          <div
            aria-hidden="true"
            className="hidden tablet:block absolute inset-y-2 -right-2.5 left-3 rounded-[28px] bg-[#EAE6DA]/90 border border-[#D5E4B6]/60 shadow-xl"
          />

          {/* Flipping Leaf Overlay (brief visual paper turn effect) */}
          {isFlipping && (
            <div
              key={`leaf-${flipKey}`}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-[28px] z-30 border border-[#D5E4B6]/70 ${
                direction === 'next' ? 'animate-leaf-next' : 'animate-leaf-prev'
              } ${
                isDarkPage
                  ? 'bg-gradient-to-r from-[#232822] via-[#171A17] to-[#232822]'
                  : 'bg-gradient-to-r from-[#ECE8DA] via-[#FBF9F4] to-[#E7E2D2]'
              }`}
            />
          )}

          {/* Active Book Sheet */}
          <article
            key={`page-${flipKey}`}
            className={`relative z-20 rounded-[24px] tablet:rounded-[28px] overflow-hidden border min-h-[480px] tablet:min-h-[560px] flex flex-col justify-between p-6 tablet:p-10 ${
              direction === 'next' ? 'animate-page-turn-next' : 'animate-page-turn-prev'
            } ${
              isDarkPage
                ? 'wrapped-paper-dark text-white border-[#B5D45D]/35'
                : 'wrapped-paper-light text-[#20251D] border-[#C9D8A7]'
            }`}
          >
            {/* Subtle historical clock-tower & botanical arch cloth engraving on dark pages */}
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

            {/* Book spine shadow on left edge */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 w-5 ${
                isDarkPage
                  ? 'bg-gradient-to-r from-black/50 to-transparent'
                  : 'bg-gradient-to-r from-[#5A4E34]/14 to-transparent'
              }`}
            />

            {/* Top Editorial Meta Line */}
            <div
              className={`relative flex items-center justify-between gap-3 pb-4 border-b text-[11px] font-display font-semibold tracking-wider uppercase ${
                isDarkPage
                  ? 'border-[#DCECB8]/15 text-[#B5D45D]'
                  : 'border-[#D5E4B6] text-[#3E7B27]'
              }`}
            >
              <span className="truncate">
                {slideIndex === 0
                  ? 'IT AZRIL CLAS · Edisi Personal'
                  : slideIndex === totalSlides - 1
                    ? 'Penutup · Gelar Kamu Semester Ini'
                    : `Bab 0${slideIndex} · ${WRAPPED_SLIDE_TITLES[slideIndex]}`}
              </span>
              <span
                className={`tabular-nums shrink-0 ${
                  isDarkPage ? 'text-[#DCECB8]/70' : 'text-[#6F7B68]'
                }`}
              >
                {slideIndex + 1} / {totalSlides}
              </span>
            </div>

            {/* Slide Body Content */}
            <div className="relative flex-1 py-6 tablet:py-8 flex flex-col justify-center">
              {/* Historical city / scholar engraving plate for chapter pages (Bab 01–05) */}
              {WRAPPED_CHAPTER_PLATES[slideIndex] && (
                <figure className="mb-5 animate-wrapped-text wrapped-delay-1">
                  <div className="relative overflow-hidden rounded-2xl border border-[#CFC6B2] bg-[#F4F0E5] aspect-[16/7]">
                    <img
                      src={WRAPPED_CHAPTER_PLATES[slideIndex].src}
                      alt={WRAPPED_CHAPTER_PLATES[slideIndex].alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover mix-blend-multiply opacity-90"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#FBF9F4]/35 via-transparent to-transparent"
                    />
                  </div>
                  <figcaption className="font-book italic text-[11px] text-[#645D4E] mt-1.5 text-right">
                    {WRAPPED_CHAPTER_PLATES[slideIndex].caption}
                  </figcaption>
                </figure>
              )}

              {slideIndex === 0 && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <div className="text-xs font-display font-semibold text-[#B5D45D] tracking-wide animate-wrapped-text wrapped-delay-1">
                      {snapshot.periodLabel || 'Kilas Balik Perjalanan Belajar'}
                    </div>
                    <h1 className="font-book text-3xl tablet:text-4xl font-bold leading-[1.12] tracking-tight text-white [text-wrap:balance] animate-wrapped-text wrapped-delay-2">
                      {snapshot.editionTitle}
                    </h1>
                    <div className="w-14 h-1 bg-[#B5D45D] rounded-full animate-wrapped-text wrapped-delay-3" />
                    <div className="pt-1 space-y-0.5 animate-wrapped-text wrapped-delay-3">
                      <div className="text-xs text-[#DCECB8]/75">
                        Buku ringkasan personal khusus untuk
                      </div>
                      <div className="font-display text-xl tablet:text-2xl font-bold text-white leading-snug">
                        {snapshot.student.fullName}
                      </div>
                      <div className="text-xs text-[#DCECB8]/80 tabular-nums">
                        NIM {snapshot.student.nim} · {snapshot.student.className} ·{' '}
                        {snapshot.student.studyProgramName}
                      </div>
                    </div>
                  </div>

                  {/* Showcase: All 7 Medals & Familiar Animal Order (Bottom to Top) */}
                  <div className="rounded-2xl bg-[#20251F]/95 border border-[#E5C15E]/25 p-3.5 tablet:p-4 space-y-2.5 animate-wrapped-text wrapped-delay-4">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/10">
                      <div className="min-w-0">
                        <div className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-[#E5C15E]">
                          Semua Medali & Urutan Familiar Hewan
                        </div>
                        <p className="text-[11px] text-[#DCECB8]/75 mt-0.5 leading-snug">
                          Diurutkan dari tingkat paling bawah (1) ke puncak (7) agar kamu bisa membandingkan pencapaianmu dengan teman lain.
                        </p>
                      </div>
                      <div className="shrink-0 flex items-center gap-1 text-[10px] font-display font-semibold text-[#B5D45D] uppercase tracking-wider pt-0.5">
                        <ArrowUp className="w-3 h-3" />
                        <span>Puncak</span>
                      </div>
                    </div>

                    <ol className="space-y-1.5" aria-label="Urutan familiar hewan dari paling atas ke paling bawah">
                      {WRAPPED_MEDAL_TIERS_TOP_DOWN.map((medal) => {
                        const isTop = medal.tier === 7;
                        const isBottom = medal.tier === 1;
                        return (
                          <li
                            key={medal.id}
                            className={`flex items-center gap-3 px-2.5 py-1.5 rounded-xl border ${
                              isTop
                                ? 'bg-[#2A2617]/80 border-[#E5C15E]/40'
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
                                  {isTop ? 'Teratas' : isBottom ? 'Dasar' : `Lv. ${medal.tier}`}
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

                    <div className="pt-1.5 flex items-center justify-between gap-2 text-[10px] text-[#DCECB8]/65">
                      <span>▼ Paling Bawah (Awal Bertumbuh)</span>
                      <span className="text-[#E5C15E]/90 font-medium text-right">
                        Buka lembar terakhir untuk melihat milikmu
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {slideIndex === 1 && (
                <div className="space-y-6">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#20251D] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.attendance.headline}
                  </h2>

                  <div className="flex items-baseline gap-4 flex-wrap animate-wrapped-text wrapped-delay-2">
                    <span className="font-display text-6xl tablet:text-7xl font-extrabold text-[#2D6818] tabular-nums leading-none">
                      {snapshot.attendance.rate}%
                    </span>
                    <span className="text-sm text-[#4E5849] tabular-nums">
                      {snapshot.attendance.hadir} dari {snapshot.attendance.total} pertemuan
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums animate-wrapped-text wrapped-delay-3">
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Hadir / Dispen</div>
                      <div className="font-display text-2xl font-bold text-[#3E7B27] mt-1">
                        {snapshot.attendance.hadir}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Hadir Beruntun</div>
                      <div className="font-display text-2xl font-bold text-[#20251D] mt-1">
                        {snapshot.attendance.bestMeetingStreak}x
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Izin & Sakit</div>
                      <div className="font-display text-2xl font-bold text-[#C27C0A] mt-1">
                        {snapshot.attendance.izin + snapshot.attendance.sakit}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Alpha</div>
                      <div className="font-display text-2xl font-bold text-[#D13447] mt-1">
                        {snapshot.attendance.alpha}
                      </div>
                    </div>
                  </div>

                  <p className="text-sm tablet:text-base text-[#4E5849] leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.attendance.message}
                  </p>
                </div>
              )}

              {slideIndex === 2 && (
                <div className="space-y-6">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#20251D] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.assignments.headline}
                  </h2>

                  <div className="flex items-baseline gap-4 flex-wrap animate-wrapped-text wrapped-delay-2">
                    <span className="font-display text-6xl tablet:text-7xl font-extrabold text-[#171A17] tabular-nums leading-none">
                      {snapshot.assignments.completionRate}%
                    </span>
                    <span className="text-sm text-[#4E5849] tabular-nums">
                      {snapshot.assignments.submitted} dari {snapshot.assignments.totalAssigned}{' '}
                      tugas kelas tuntas
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums animate-wrapped-text wrapped-delay-3">
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Rata-Rata Nilai</div>
                      <div className="font-display text-2xl font-bold text-[#3E7B27] mt-1">
                        {snapshot.assignments.avgScore !== null
                          ? snapshot.assignments.avgScore
                          : '—'}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Nilai Tertinggi</div>
                      <div className="font-display text-2xl font-bold text-[#20251D] mt-1">
                        {snapshot.assignments.bestScore !== null
                          ? snapshot.assignments.bestScore
                          : '—'}
                      </div>
                    </div>
                  </div>

                  {snapshot.assignments.bestAssignmentTitle && (
                    <div className="p-4 rounded-2xl bg-[#DCECB8]/75 border border-[#B5D45D]">
                      <div className="text-[11px] font-display font-bold text-[#3E7B27] uppercase tracking-wider">
                        Karya Paling Menonjol
                      </div>
                      <div className="font-display text-sm tablet:text-base font-bold text-[#171A17] mt-1">
                        {snapshot.assignments.bestAssignmentTitle}
                      </div>
                    </div>
                  )}

                  <p className="text-sm tablet:text-base text-[#4E5849] leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.assignments.message}
                  </p>
                </div>
              )}

              {slideIndex === 3 && (
                <div className="space-y-5">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#20251D] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.points.headline}
                  </h2>

                  <div className="flex items-center justify-between gap-4 flex-wrap animate-wrapped-text wrapped-delay-2">
                    <div className="flex items-baseline gap-4 flex-wrap">
                      <span className="font-display text-5xl tablet:text-6xl font-extrabold text-[#2D6818] tabular-nums leading-none">
                        {snapshot.points.totalPoints.toLocaleString('id-ID')}
                      </span>
                      <span className="text-sm text-[#4E5849]">
                        Poin Akademik · Andalan: {snapshot.points.topSourceLabel}
                      </span>
                    </div>

                    {snapshot.points.everTop5 && snapshot.points.bestRankEver && (
                      <div className="px-3.5 py-2.5 rounded-2xl bg-[#171A17] border border-[#E5C15E]/70 text-white flex items-center gap-3 tabular-nums">
                        <div className="w-8 h-8 rounded-xl bg-[#E5C15E]/15 text-[#E5C15E] flex items-center justify-center shrink-0">
                          <Trophy className="w-4 h-4" />
                        </div>
                        <div className="leading-tight">
                          <div className="text-[10px] font-display font-bold tracking-wider uppercase text-[#E5C15E]">
                            Pernah 5 Besar Leaderboard
                          </div>
                          <div className="text-xs tablet:text-sm font-display font-bold text-white mt-0.5">
                            Terbaik #{snapshot.points.bestRankEver}
                            {snapshot.points.bestRankTotal ? ` / ${snapshot.points.bestRankTotal}` : ''}{' '}
                            <span className="font-normal text-[#DCECB8]/85 text-[11px]">
                              · {snapshot.points.bestRankScopeLabel ?? 'Leaderboard'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums">
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">
                        Ranking {snapshot.student.className}
                      </div>
                      <div className="font-display text-2xl font-bold text-[#171A17] mt-1">
                        {snapshot.points.classRank > 0 ? `#${snapshot.points.classRank}` : '—'}
                        <span className="text-xs font-medium text-[#6F7B68] ml-1.5">
                          / {snapshot.points.classTotal}
                        </span>
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">
                        Ranking {snapshot.student.studyProgramName}
                      </div>
                      <div className="font-display text-2xl font-bold text-[#3E7B27] mt-1">
                        {snapshot.points.programRank > 0 ? `#${snapshot.points.programRank}` : '—'}
                        <span className="text-xs font-medium text-[#6F7B68] ml-1.5">
                          / {snapshot.points.programTotal}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-[#D5E4B6] border-t border-b border-[#D5E4B6] text-xs tablet:text-sm animate-wrapped-text wrapped-delay-3">
                    {[
                      { label: 'Absensi & Kehadiran', val: snapshot.points.fromAttendance },
                      { label: 'Tugas & Penilaian', val: snapshot.points.fromAssignments },
                      { label: 'Keaktifan Diskusi & Tanya Jawab', val: snapshot.points.fromActivity },
                      { label: 'Bonus & Penyesuaian', val: snapshot.points.fromBonus },
                    ].map((row) => (
                      <div key={row.label} className="py-2.5 flex items-center justify-between">
                        <span className="text-[#4E5849]">{row.label}</span>
                        <span className="font-display font-bold text-[#2D6818] tabular-nums">
                          {row.val >= 0 ? '+' : ''}
                          {row.val}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-sm text-[#4E5849] leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.points.message}
                  </p>
                </div>
              )}

              {slideIndex === 4 && (
                <div className="space-y-5">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#20251D] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    {snapshot.growth.headline}
                  </h2>

                  <div className="p-5 rounded-2xl bg-[#171A17] text-white space-y-1.5 animate-wrapped-text wrapped-delay-2">
                    <div className="text-xs font-display font-bold text-[#B5D45D] uppercase tracking-wider">
                      Level {snapshot.growth.currentLevel}
                    </div>
                    <div className="font-book text-2xl tablet:text-3xl font-bold">
                      {snapshot.growth.levelTitle}
                    </div>
                    <div className="text-xs tablet:text-sm text-[#DCECB8]/85 tabular-nums">
                      {snapshot.growth.totalExp.toLocaleString('id-ID')} Total EXP ·{' '}
                      {snapshot.growth.totalLoginDays} Hari Aktif Belajar
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 tabular-nums">
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Best Login Streak</div>
                      <div className="font-display text-2xl font-bold text-[#C27C0A] mt-1">
                        {snapshot.growth.bestStreak} Hari
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Streak Saat Ini</div>
                      <div className="font-display text-2xl font-bold text-[#20251D] mt-1">
                        {snapshot.growth.currentStreak} Hari
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Badge Streak</div>
                      <div className="font-display text-2xl font-bold text-[#3E7B27] mt-1">
                        {snapshot.growth.achievementsCount}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-[#D5E4B6]">
                      <div className="text-xs text-[#6F7B68] font-medium">Materi Selesai</div>
                      <div className="font-display text-2xl font-bold text-[#20251D] mt-1">
                        {snapshot.growth.materialsPercent}%
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[#4E5849] leading-relaxed animate-wrapped-text wrapped-delay-4">
                    {snapshot.growth.message}
                  </p>
                </div>
              )}

              {slideIndex === 5 && (
                <div className="space-y-5">
                  <h2 className="font-book text-2xl tablet:text-4xl font-bold text-[#20251D] leading-tight [text-wrap:balance] animate-wrapped-text wrapped-delay-1">
                    Hal yang Paling Membanggakan Darimu
                  </h2>

                  <div className="space-y-3">
                    {snapshot.honors.map((honor, idx) => (
                      <div
                        key={honor.id}
                        className={`p-4 rounded-2xl bg-white border border-[#D5E4B6] flex items-start justify-between gap-4 animate-wrapped-text wrapped-delay-${Math.min(idx + 2, 6)}`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#DCECB8] text-[#2D6818] flex items-center justify-center shrink-0 mt-0.5">
                            <Award className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-sm tablet:text-base font-bold text-[#20251D]">
                              {honor.title}
                            </div>
                            <p className="text-xs tablet:text-sm text-[#4E5849] mt-0.5 leading-relaxed">
                              {honor.description}
                            </p>
                          </div>
                        </div>
                        <span className="font-display text-xs font-bold text-[#3E7B27] tabular-nums whitespace-nowrap shrink-0 pt-1">
                          {honor.metric}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {slideIndex === 6 && (() => {
                const semesterTitle = resolveWrappedSemesterTitle(snapshot);
                const personalPrayer = resolvePersonalPrayer(snapshot);
                return (
                  <div className="relative space-y-4 overflow-hidden">
                    {/* Lightweight celebratory confetti burst after stamp lands */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 -top-6 h-[360px] overflow-hidden z-10"
                    >
                      {LIGHT_CONFETTI_PIECES.map((p, idx) => (
                        <span
                          key={`${flipKey}-cf-${idx}`}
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

                    {/* Header: Student Name & Big Title Typography */}
                    <div className="relative z-20 text-center space-y-1.5">
                      <div className="text-[11px] font-display font-bold tracking-[0.18em] uppercase text-[#E5C15E] animate-wrapped-text wrapped-delay-1">
                        Gelar Kamu Semester Ini
                      </div>
                      <div className="text-sm tablet:text-base font-display font-semibold text-[#DCECB8] animate-wrapped-text wrapped-delay-2">
                        {snapshot.student.fullName}
                      </div>
                      <h2 className="font-book text-3xl tablet:text-[42px] font-bold text-[#FFF6D8] leading-[1.1] tracking-tight [text-wrap:balance] pt-0.5 animate-wrapped-text wrapped-delay-3">
                        {semesterTitle.name}
                      </h2>
                      <div className="mx-auto w-16 h-0.5 bg-[#E5C15E]/80 rounded-full mt-2 animate-wrapped-text wrapped-delay-3" />
                    </div>

                    {/* Centerpiece: Gold Circular Stamp SVG + Familiar Animal SVG */}
                    <div className="relative z-20 rounded-2xl bg-[#232822]/90 border border-[#E5C15E]/30 px-4 py-5 tablet:px-6 tablet:py-6 flex flex-col tablet:flex-row items-center justify-center gap-5 tablet:gap-7">
                      {/* Stamp slams onto the page */}
                      <div className="shrink-0 animate-stamp-slam">
                        <TitleStampArtwork
                          titleId={semesterTitle.id}
                          topText={semesterTitle.stampTopText}
                          bottomText={semesterTitle.stampBottomText}
                          className="w-32 h-32 tablet:w-36 tablet:h-36 drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
                        />
                      </div>

                      <div
                        aria-hidden="true"
                        className="hidden tablet:block w-px h-28 bg-[#E5C15E]/20 shrink-0"
                      />

                      {/* Familiar animal fades & rises gently after stamp */}
                      <div className="flex flex-col items-center text-center animate-familiar-reveal min-w-0">
                        <FamiliarAnimalArtwork
                          titleId={semesterTitle.id}
                          familiarName={semesterTitle.familiarName}
                          className="w-36 h-28 tablet:w-44 tablet:h-32"
                        />
                        <div className="font-book text-base tablet:text-lg font-bold text-white mt-1">
                          Familiar: {semesterTitle.familiarName}
                        </div>
                        <div className="text-xs text-[#DCECB8]/85 mt-0.5 max-w-[230px] leading-snug">
                          {semesterTitle.familiarMeaning}
                        </div>
                      </div>
                    </div>

                    {/* Real-data explanation & next-semester encouragement */}
                    <div className="relative z-20 space-y-2 text-center px-1 tablet:px-3">
                      <div className="text-[11px] font-display font-bold tracking-wider uppercase text-[#B5D45D] animate-wrapped-text wrapped-delay-5">
                        {semesterTitle.highlightMetric}
                      </div>
                      <p className="text-xs tablet:text-sm text-[#F5FAEA]/95 leading-relaxed animate-wrapped-text wrapped-delay-6">
                        {semesterTitle.reasonText}
                      </p>
                      <p className="font-book italic text-xs tablet:text-sm text-[#EBD284] leading-relaxed pt-0.5 animate-wrapped-text wrapped-delay-7">
                        “{semesterTitle.encouragement}”
                      </p>
                    </div>

                    {/* Personal Heartfelt Prayer & Wishes */}
                    <div className="relative z-20 rounded-2xl bg-[#1F241D]/95 border border-[#E5C15E]/35 px-4 py-4 tablet:px-5 tablet:py-4 text-center space-y-2 animate-wrapped-text wrapped-delay-7">
                      <div className="inline-flex items-center justify-center gap-1.5 text-[10px] font-display font-bold tracking-[0.16em] uppercase text-[#E5C15E]">
                        <Heart className="w-3.5 h-3.5 fill-[#E5C15E]/25" />
                        <span>Do&apos;a & Harapan Baik Untukmu</span>
                      </div>
                      <p className="font-book italic text-xs tablet:text-[13.5px] text-[#FFF7DF]/95 leading-relaxed">
                        {personalPrayer}
                      </p>
                    </div>

                    {/* Per-Sheet Image Download Studio on Final Slide (unchanged controls) */}
                    <div className="relative z-20 pt-3 border-t border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-display text-sm font-bold text-white">
                            Unduh Kenangan Per Lembar (PNG)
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
                        {WRAPPED_SLIDE_TITLES.map((title, idx) => {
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
                                <div className="text-[10px] font-display font-semibold text-[#B5D45D] tabular-nums">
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
                );
              })()}
            </div>

            {/* Sheet Footer */}
            <div
              className={`relative pt-4 border-t flex items-center justify-between gap-3 text-[11px] ${
                isDarkPage
                  ? 'border-[#DCECB8]/15 text-[#DCECB8]/65'
                  : 'border-[#D5E4B6] text-[#6F7B68]'
              }`}
            >
              <span className="truncate">{snapshot.student.fullName}</span>
              <span className="tabular-nums shrink-0">{snapshot.student.className}</span>
            </div>
          </article>
        </div>
      </main>

      {/* Bottom Book Navigation Footer */}
      <footer className="relative z-20 shrink-0 px-4 tablet:px-8 py-4 border-t border-white/10 bg-[#101210]/95">
        {!isLast && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-white/10 overflow-hidden"
          >
            <div
              key={`timer-${flipKey}`}
              className="h-full bg-[#B5D45D] animate-wrapped-timer-bar"
            />
          </div>
        )}
        <div className="max-w-[680px] mx-auto flex flex-col gap-3">
          {/* Progress dots */}
          <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Pilih lembar Wrapped">
            {WRAPPED_SLIDE_TITLES.map((title, idx) => {
              const lockedForward = idx > slideIndex && secondsLeft > 0;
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
                      ? 'w-7 bg-[#B5D45D]'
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
                className="h-11 px-5 tablet:px-6 rounded-full bg-[#B5D45D] hover:bg-[#C5E370] text-[#171A17] text-xs tablet:text-sm font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Baca dari Awal</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={secondsLeft > 0}
                onClick={() => goToSlide(slideIndex + 1)}
                className="h-11 px-5 tablet:px-6 rounded-full bg-[#B5D45D] hover:bg-[#C5E370] text-[#171A17] text-xs tablet:text-sm font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap tabular-nums"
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
