import { BookOpen } from 'lucide-react';

interface FloatingWrappedBookProps {
  title: string;
  isNew: boolean;
  onOpen: () => void;
}

export function FloatingWrappedBook({ title, isNew, onOpen }: FloatingWrappedBookProps) {
  return (
    <div className="fixed bottom-24 right-4 desktop:bottom-8 desktop:right-8 z-[65]">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Buka buku Wrapped: ${title}`}
        className="group relative flex flex-col items-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B5D45D] focus-visible:ring-offset-2 rounded-2xl"
      >
        {/* Soft warm halo */}
        <span
          aria-hidden="true"
          className="animate-book-halo absolute inset-0 -m-2 rounded-full bg-[#B5D45D]/40 blur-xl pointer-events-none"
        />

        {/* Miniature 3D Hardcover Book */}
        <div className="animate-book-float relative transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
          {/* Paper thickness / stacked pages edge */}
          <div
            aria-hidden="true"
            className="absolute -bottom-1.5 left-1.5 right-0 h-3 rounded-b-[10px] bg-[#F5F2E9] border border-[#D5E4B6]"
          />
          <div
            aria-hidden="true"
            className="absolute top-1.5 -right-1 bottom-0.5 w-2 rounded-r-[8px] bg-[#EDE9DD] border border-[#D5E4B6]"
          />

          {/* Book Cover */}
          <div className="relative w-[72px] h-[88px] tablet:w-[82px] tablet:h-[100px] rounded-l-[6px] rounded-r-[12px] bg-[#171A17] border border-[#B5D45D]/60 shadow-[0_18px_36px_rgba(16,18,16,0.38)] overflow-hidden flex flex-col justify-between p-2.5">
            {/* Spine crease */}
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-[#0C0E0C] via-[#262C24] to-transparent"
            />
            {/* Gold-lime bookmark ribbon */}
            <span
              aria-hidden="true"
              className="absolute top-0 right-3 w-2.5 h-6 bg-[#B5D45D] [clip-path:polygon(0_0,100%_0,100%_100%,50%_76%,0_100%)]"
            />

            <div className="relative z-10 pl-1.5 pt-1 text-left">
              <div className="text-[7px] tablet:text-[8px] font-display font-bold tracking-[0.14em] text-[#B5D45D] uppercase">
                Edisi
              </div>
              <div className="font-book text-[12px] tablet:text-[13px] font-bold leading-tight text-white mt-0.5">
                Wrapped
              </div>
            </div>

            <div className="relative z-10 pl-1.5 flex items-center justify-between border-t border-[#B5D45D]/25 pt-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#B5D45D]" />
              <span className="text-[7px] font-display font-semibold text-[#DCECB8]/85 tracking-wider">
                BUKA
              </span>
            </div>
          </div>

          {isNew && (
            <span className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded-full bg-[#B5D45D] text-[#171A17] text-[9px] font-display font-extrabold tracking-wide shadow-sm">
              BARU
            </span>
          )}
        </div>

        {/* Clean floating caption */}
        <span className="relative mt-2.5 px-3 py-1 rounded-full bg-[#171A17]/95 text-[#F5FAEA] text-[11px] font-display font-semibold shadow-md whitespace-nowrap">
          Buka Wrapped
        </span>
      </button>
    </div>
  );
}
