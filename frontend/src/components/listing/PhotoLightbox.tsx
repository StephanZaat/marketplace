import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useLang } from "../../contexts/LanguageContext";
import { useSwipe } from "../../hooks/useSwipe";
import PhotoStrip from "./PhotoStrip";

interface Props {
  images: string[];
  thumbnails: string[];
  alt: string;
  index: number;
  onSelect: (index: number) => void;
  onStep: (by: 1 | -1) => void;
  onClose: () => void;
}

/** The photos over the whole screen. Arrow keys and swiping work, Escape closes. */
export default function PhotoLightbox({ images, thumbnails, alt, index, onSelect, onStep, onClose }: Props) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useSwipe(onStep);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const arrow = "absolute top-1/2 -translate-y-1/2 z-10 text-white/80 hover:text-white p-2 bg-black/40 rounded-full";
  return (
    <dialog
      ref={ref}
      aria-label={alt}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onStep(-1);
        if (e.key === "ArrowRight") onStep(1);
      }}
      className="m-0 w-screen h-dvh max-w-none max-h-none bg-black/90 text-white open:flex flex-col overflow-hidden"
      {...swipe}
    >
      <button type="button" onClick={onClose} aria-label={t.close} className="absolute top-4 right-4 z-10 text-white/80 hover:text-white p-2 bg-black/40 rounded-full">
        <X className="w-6 h-6" />
      </button>
      {images.length > 1 && (
        <>
          <button type="button" onClick={() => onStep(-1)} aria-label={t.previousPhoto} className={`${arrow} left-4`}>
            <ChevronLeft className="w-7 h-7" />
          </button>
          <button type="button" onClick={() => onStep(1)} aria-label={t.nextPhoto} className={`${arrow} right-4`}>
            <ChevronRight className="w-7 h-7" />
          </button>
        </>
      )}
      <div className="flex-1 min-h-0 flex items-center justify-center px-2 sm:px-12" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <img src={images[index]} alt={alt} className="max-w-full max-h-full object-contain select-none" draggable={false} />
      </div>
      {images.length > 1 && (
        <PhotoStrip images={images} thumbnails={thumbnails} index={index} onSelect={onSelect} className="shrink-0 py-3 px-4 mx-auto max-w-full" activeClass="border-white" />
      )}
    </dialog>
  );
}
