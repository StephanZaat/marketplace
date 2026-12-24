import { useLang } from "../../contexts/LanguageContext";

interface Props {
  images: string[];
  thumbnails: string[];
  index: number;
  onSelect: (index: number) => void;
  className?: string;
  activeClass: string;
}

/** The row of small photos to pick from. */
export default function PhotoStrip({ images, thumbnails, index, onSelect, className = "", activeClass }: Props) {
  const { t } = useLang();
  return (
    <div className={`flex gap-2 overflow-x-auto scrollbar-none ${className}`}>
      {images.map((image, i) => (
        <button
          key={image}
          type="button"
          onClick={() => onSelect(i)}
          aria-label={t.photoOf.replace("{n}", String(i + 1)).replace("{total}", String(images.length))}
          aria-current={i === index}
          className={`shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors ${i === index ? activeClass : "border-transparent opacity-80 hover:opacity-100"}`}
        >
          <img src={thumbnails?.[i] ?? image} alt="" className="w-full h-full object-cover" draggable={false} />
        </button>
      ))}
    </div>
  );
}
