import { WifiOff } from "lucide-react";
import { useLang } from "../contexts/LanguageContext";

/** Loading failed: say so and offer to try again, never show it as "nothing found". */
export default function LoadError({ onRetry, className = "py-16" }: { onRetry: () => void; className?: string }) {
  const { t } = useLang();
  return (
    <div role="alert" className={`text-center ${className}`}>
      <WifiOff className="w-8 h-8 mx-auto mb-3 text-gray-300" aria-hidden />
      <p className="text-gray-500 mb-4">{t.loadFailed}</p>
      <button type="button" onClick={onRetry} className="btn-secondary">{t.tryAgain}</button>
    </div>
  );
}
