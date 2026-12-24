import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Image as ImageIcon } from "lucide-react";
import { useLang } from "../../contexts/LanguageContext";
import { useSwipe } from "../../hooks/useSwipe";
import PhotoLightbox from "./PhotoLightbox";
import PhotoStrip from "./PhotoStrip";

interface Props {
  images: string[];
  thumbnails: string[];
  alt: string;
}

export default function PhotoGallery({ images, thumbnails, alt }: Props) {
  const { t } = useLang();
  const [index, setIndex] = useState(0);
  const [browsed, setBrowsed] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const count = images.length;

  const show = (i: number) => { setIndex((i + count) % count); setBrowsed(true); };
  const step = (by: 1 | -1) => { if (count > 1) show(index + by); };
  const swipe = useSwipe(step);

  // Full photos are heavy: fetch the next one only for people who are looking through them
  useEffect(() => {
    if (browsed && count > 1) new Image().src = images[(index + 1) % count];
  }, [browsed, index, count, images]);

  if (count === 0) {
    return (
      <div className="aspect-[4/3] bg-gray-100 rounded-xl flex items-center justify-center text-gray-300">
        <ImageIcon className="w-20 h-20" strokeWidth={1} aria-hidden />
      </div>
    );
  }

  const arrow = "absolute top-1/2 -translate-y-1/2 bg-black/40 text-white p-2 rounded-full hover:bg-black/60";
  return (
    <>
      <div className="relative aspect-[4/3] bg-gray-100 rounded-xl overflow-hidden" {...swipe}>
        <button type="button" onClick={() => setEnlarged(true)} aria-label={t.enlargePhoto} className="block w-full h-full cursor-zoom-in">
          <img src={images[index]} alt={alt} className="w-full h-full object-cover" draggable={false} />
        </button>
        {count > 1 && (
          <>
            <button type="button" onClick={() => step(-1)} aria-label={t.previousPhoto} className={`${arrow} left-2`}>
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => step(1)} aria-label={t.nextPhoto} className={`${arrow} right-2`}>
              <ChevronRight className="w-5 h-5" />
            </button>
            <span className="absolute bottom-2 right-2 bg-black/50 text-white text-xs px-2 py-0.5 rounded-full" aria-hidden>
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>
      {count > 1 && <PhotoStrip thumbnails={thumbnails} images={images} index={index} onSelect={show} className="mt-3" activeClass="border-ocean-500" />}
      {enlarged && (
        <PhotoLightbox images={images} thumbnails={thumbnails} alt={alt} index={index} onSelect={show} onStep={step} onClose={() => setEnlarged(false)} />
      )}
    </>
  );
}
