import { useRef } from "react";
import { AlertCircle, RotateCw, Upload, X } from "lucide-react";
import { useLang } from "../contexts/LanguageContext";
import { MAX_PHOTOS, Photo, PhotoUploads, photoSrc } from "../hooks/usePhotoUploads";
import Hint from "./Hint";

// Without HEIC in the list, iPhones hand over a JPEG by themselves.
const ACCEPT = "image/jpeg,image/png,image/webp";

interface OverlayProps {
  photo: Photo;
  position: number;
  onRetry: () => void;
  onMakeFirst: () => void;
}

function TileOverlay({ photo, position, onRetry, onMakeFirst }: OverlayProps) {
  const { t } = useLang();
  if (photo.kind === "new" && photo.status === "uploading") {
    return (
      <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center">
        <div className="w-3/4 bg-gray-600 rounded-full h-1.5 overflow-hidden">
          <div className="bg-white h-full rounded-full transition-all duration-200" style={{ width: `${photo.progress}%` }} />
        </div>
        <span className="text-white text-[10px] mt-1 font-medium">{photo.progress}%</span>
      </div>
    );
  }
  if (photo.kind === "new" && photo.status === "error") {
    return (
      <div className="absolute inset-0 bg-red-900/60 flex flex-col items-center justify-center gap-1 text-white">
        <AlertCircle className="w-5 h-5" aria-hidden />
        <span className="text-[10px] font-medium">{t.photoUploadFailed}</span>
        <button
          type="button"
          onClick={onRetry}
          className="flex items-center gap-1 text-xs font-semibold bg-white/20 hover:bg-white/30 rounded-full px-2 py-1"
        >
          <RotateCw className="w-3 h-3" aria-hidden />
          {t.retryUpload}
        </button>
      </div>
    );
  }
  const bar = "absolute bottom-0 inset-x-0 text-xs text-center py-1.5 font-medium";
  if (position === 0) return <div className={`${bar} bg-ocean-700/90 text-white`}>{t.thumbnail}</div>;
  return (
    <button type="button" onClick={onMakeFirst} aria-label={`${t.makeFirst} (${position + 1})`} className={`${bar} bg-black/50 hover:bg-black/70 text-white`}>
      {t.makeFirst}
    </button>
  );
}

/** Photo grid for the listing form: add (uploads immediately), choose the first one, reorder by drag, retry, remove. */
export default function PhotoUploader({ uploads }: { uploads: PhotoUploads }) {
  const { t } = useLang();
  const { photos, addFiles, retry, remove, move } = uploads;
  const dragIdx = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <div className="relative flex items-center gap-1.5 mb-1">
        <h2 className="text-sm font-medium text-gray-700">
          {t.fieldPhotos} * <span className="text-gray-400 font-normal">({photos.length}/{MAX_PHOTOS})</span>
        </h2>
        <Hint about={t.fieldPhotos}>
          <p className="font-semibold mb-1.5">{t.photoTips}</p>
          <ul className="space-y-1 text-gray-300">
            <li>• {t.photoTip1}</li>
            <li>• {t.photoTip2}</li>
            <li>• {t.photoTip3}</li>
            <li>• {t.photoTip4}</li>
          </ul>
        </Hint>
      </div>
      <p className="text-xs text-gray-500 mb-2">{t.photoOrderHint}</p>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-2">
        {photos.map((photo, idx) => (
          <div
            key={photo.id}
            draggable
            onDragStart={() => { dragIdx.current = idx; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              const from = dragIdx.current;
              dragIdx.current = null;
              if (from !== null) move(from, idx);
            }}
            className="relative aspect-square rounded-lg overflow-hidden bg-gray-100 cursor-grab active:cursor-grabbing select-none"
          >
            <img src={photoSrc(photo)} alt="" className="w-full h-full object-cover pointer-events-none" />
            <TileOverlay photo={photo} position={idx} onRetry={() => retry(photo.id)} onMakeFirst={() => move(idx, 0)} />
            <button
              type="button"
              aria-label={`${t.removePhoto} (${idx + 1})`}
              onClick={() => void remove(photo.id)}
              className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1.5 hover:bg-black/70"
            >
              <X className="w-3.5 h-3.5" aria-hidden />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="aspect-square rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-500 hover:border-ocean-400 hover:text-ocean-500 transition-colors"
          >
            <Upload className="w-5 h-5 mb-1" aria-hidden />
            <span className="text-xs">{t.addPhoto}</span>
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        aria-label={t.addPhoto}
        onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
      />
    </>
  );
}
