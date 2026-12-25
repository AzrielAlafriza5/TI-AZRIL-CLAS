import { BookOpen, ArrowRight } from 'lucide-react';

interface FloatingWrappedBookProps {
  title: string;
  isNew: boolean;
  onOpen: () => void;
}

/**
 * Floating 3D hardcover Wrapped book placed prominently at the very top
 * of the Student Dashboard home page (Beranda).
 */
export function FloatingWrappedBook({ title, isNew, onOpen }: FloatingWrappedBookProps) {
  return (
    <section
      aria-label="Buku Wrapped Personal Mahasiswa"
      className="relative rounded-[24px] overflow-hidden wrapped-paper-dark border border-[#B5D45D]/40 p-5 tablet:p-6 flex flex-col tablet:flex-row tablet:items-center justify-between gap-5"
    >
      {/* Subtle warm editorial halo behind floating book */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -left-10 w-56 h-56 rounded-full bg-[#B5D45D]/18 blur-3xl"
      />

      <button
        type="button"
        onClick={onOpen}
        aria-label={`Buka buku Wrapped: ${title}`}
        className="group relative flex items-center gap-5 tablet:gap-6 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B5D45D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#171A17] rounded-2xl min-w-0 flex-1"
      >
        {/* Floating Miniature 3D Hardcover Book */}
        <div className="relative shrink-0 py-1 px-1">
          <span
            aria-hidden="true"
            className="animate-book-halo absolute inset-0 -m-1 rounded-full bg-[#B5D45D]/35 blur-lg pointer-events-none"
          />

          <div className="animate-book-float relative transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
            {/* Stacked paper edge */}
            <div
              aria-hidden="true"
              className="absolute -bottom-1 left-1 right-0 h-2.5 rounded-b-[8px] bg-[#F5F2E9] border border-[#D5E4B6]"
            />
            <div
              aria-hidden="true"
              className="absolute top-1.5 -right-1 bottom-0.5 w-1.5 rounded-r-[6px] bg-[#EDE9DD] border border-[#D5E4B6]"
            />

            {/* Hardcover face */}
            <div className="relative w-[62px] h-[78px] tablet:w-[70px] tablet:h-[86px] rounded-l-[5px] rounded-r-[10px] bg-[#171A17] border border-[#E5C15E]/60 shadow-[0_14px_28px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col justify-between p-2">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-[#0B0D0B] via-[#262C24] to-transparent"
              />
              <span
                aria-hidden="true"
                className="absolute top-0 right-2.5 w-2 h-5 bg-[#B5D45D] [clip-path:polygon(0_0,100%_0,100%_100%,50%_75%,0_100%)]"
              />

              <div className="relative z-10 pl-1 pt-0.5">
                <div className="text-[6px] tablet:text-[7px] font-display font-bold tracking-[0.14em] text-[#E5C15E] uppercase">
                  Edisi
                </div>
                <div className="font-book text-[11px] tablet:text-[12px] font-bold leading-tight text-white mt-0.5">
                  Wrapped
                </div>
              </div>

              <div className="relative z-10 pl-1 flex items-center justify-between border-t border-[#E5C15E]/25 pt-1">
                <BookOpen className="w-3 h-3 text-[#B5D45D]" />
                <span className="text-[6px] font-display font-semibold text-[#DCECB8]/85 tracking-wider">
                  BUKA
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Editorial Copy */}
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-display font-semibold tracking-wider uppercase text-[#E5C15E]">
            <span>Buku Ringkasan Personal</span>
            {isNew && (
              <>
                <span aria-hidden="true" className="text-[#DCECB8]/40">
                  ·
                </span>
                <span className="text-[#B5D45D]">Baru Dirilis</span>
              </>
            )}
          </div>
          <h2 className="font-book text-xl tablet:text-2xl font-bold text-white leading-snug truncate">
            {title}
          </h2>
          <p className="text-xs tablet:text-sm text-[#DCECB8]/80 leading-relaxed line-clamp-2">
            Ketuk buku untuk membuka kisah perjalanan belajarmu, urutan medali familiar, serta do&apos;a personal untuk semester berikutnya.
          </p>
        </div>
      </button>

      <div className="shrink-0 relative z-10">
        <button
          type="button"
          onClick={onOpen}
          className="w-full tablet:w-auto h-11 px-6 rounded-full bg-[#B5D45D] hover:bg-[#C5E370] text-[#171A17] text-sm font-display font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>Buka Wrapped</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
