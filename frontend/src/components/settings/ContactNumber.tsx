import { ReactNode } from "react";
import { useLang } from "../../contexts/LanguageContext";
import Hint from "../Hint";
import PhoneInput from "../PhoneInput";

interface Props {
  id: string;
  label: string;
  icon: ReactNode;
  value: string;
  onChange: (value: string) => void;
  isPublic: boolean;
  onPublicChange: (isPublic: boolean) => void;
  publicHint: string;
}

/** A phone or WhatsApp number and whether other people may see it. */
export default function ContactNumber({ id, label, icon, value, onChange, isPublic, onPublicChange, publicHint }: Props) {
  const { t } = useLang();
  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm text-gray-700 mb-1">{icon} {label}</label>
      <PhoneInput id={id} value={value} onChange={onChange} placeholder={label} />
      <div className="relative flex items-center gap-1.5 mt-1.5">
        <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer select-none">
          <input type="checkbox" checked={isPublic && !!value} onChange={(e) => onPublicChange(e.target.checked)} disabled={!value} className="rounded" />
          {t.publicLabel}
        </label>
        <Hint about={`${label}, ${t.publicLabel}`}>{publicHint}</Hint>
      </div>
    </div>
  );
}
