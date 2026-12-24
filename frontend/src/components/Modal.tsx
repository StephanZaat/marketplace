import { ReactNode, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { useLang } from "../contexts/LanguageContext";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Shown inside: a toast would be hidden behind the dialog. */
  error?: string | null;
  className?: string;
}

/** The browser's own dialog: it keeps the focus inside and closes with Escape. */
export default function Modal({ title, onClose, children, error, className = "max-w-sm" }: Props) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className={`m-auto w-[calc(100%-2rem)] ${className} rounded-2xl bg-white shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm`}
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <h2 id={titleId} className="text-lg font-bold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="p-1 -m-1 text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    </dialog>
  );
}
