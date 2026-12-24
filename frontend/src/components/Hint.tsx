import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";
import { useLang } from "../contexts/LanguageContext";

/** A question mark that explains a field. Opens with a tap or the keyboard, not only on hover. */
export default function Hint({ about, children }: { about: string; children: ReactNode }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  return (
    <span ref={ref} className="inline-flex">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`${t.help}: ${about}`}
        aria-expanded={open}
        aria-controls={id}
        className="p-1 -m-1 text-gray-400 hover:text-ocean-600"
      >
        <HelpCircle className="w-4 h-4" aria-hidden />
      </button>
      {open && (
        // Placed against the nearest `relative` parent, so it never runs off a phone's screen
        <div id={id} role="note" className="absolute left-0 top-full mt-1 z-20 w-72 max-w-full bg-gray-900 text-white text-xs font-normal normal-case tracking-normal rounded-lg p-3 shadow-xl">
          {children}
        </div>
      )}
    </span>
  );
}
