import { startTransition, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { ArrowDownToLine, LogOut, Phone } from "lucide-react";
import toast from "react-hot-toast";
import api, { UserMe } from "../api";
import AvatarSection from "../components/settings/AvatarSection";
import ContactNumber from "../components/settings/ContactNumber";
import DeleteAccount from "../components/settings/DeleteAccount";
import LanguagePicker from "../components/settings/LanguagePicker";
import WhatsAppIcon from "../components/WhatsAppIcon";
import { useAuth } from "../contexts/AuthContext";
import { Lang, useLang } from "../contexts/LanguageContext";
import { apiErrorMessage } from "../lib/apiError";
import { ARUBA_AREAS } from "../lib/arubaAreas";

interface FormData {
  full_name: string;
  location: string;
  phone: string;
  whatsapp: string;
}

const list = (text: string | null) => (text ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export default function Settings() {
  const { user, logout } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  if (!user) return null; // RequireAuth shows this page to users only
  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-10">
      <ProfileForm user={user} />
      <button
        type="button"
        // Both in one go: with only the logout done, this page would ask to log in
        onClick={() => startTransition(() => { navigate("/"); logout(); })}
        className="btn-secondary w-full justify-center gap-2 mt-6"
      >
        <LogOut className="w-4 h-4" aria-hidden /> {t.logOut}
      </button>
      <DeleteAccount email={user.email} />
    </div>
  );
}

function ProfileForm({ user }: { user: UserMe }) {
  const { updateUser } = useAuth();
  const { t, lang, setLang } = useLang();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [siteLang, setSiteLang] = useState<Lang>(user.preferred_language === "en" || user.preferred_language === "es" ? user.preferred_language : lang);
  const [spoken, setSpoken] = useState<string[]>(() => {
    const saved = list(user.languages);
    return saved.length ? saved : [lang === "es" ? "spanish" : "english"];
  });
  const [isPublic, setIsPublic] = useState(() => ({
    phone: list(user.contact_method).includes("phone"),
    whatsapp: list(user.contact_method).includes("whatsapp"),
  }));

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    defaultValues: {
      full_name: user.full_name ?? "",
      location: user.location ?? "",
      phone: user.phone ?? "",
      whatsapp: user.whatsapp ?? "",
    },
  });
  const numbers = { phone: watch("phone"), whatsapp: watch("whatsapp") };

  const setNumber = (kind: "phone" | "whatsapp", value: string) => {
    setValue(kind, value, { shouldDirty: true });
    // A first number is there to be called. A number that was private stays private.
    if (value && !numbers[kind] && !user[kind]) setIsPublic((prev) => ({ ...prev, [kind]: true }));
  };

  const onSubmit = async (data: FormData) => {
    setSaving(true);
    try {
      const methods = (["phone", "whatsapp"] as const).filter((kind) => isPublic[kind] && data[kind]);
      const res = await api.patch<UserMe>("/users/me", {
        ...data,
        contact_method: methods.join(",") || null,
        languages: spoken.join(","),
        preferred_language: siteLang,
      });
      updateUser(res.data);
      setLang(siteLang);
      toast.success(t.profileUpdated);
      navigate(`/profile/${user.id}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, t.failedToSaveProfile));
      setSaving(false);
    }
  };

  return (
    <>
      <h1 className="text-2xl font-bold text-gray-900 mb-8">{t.settingsTitle}</h1>
      <AvatarSection user={user} />

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="card p-6 space-y-5">
        <div>
          <label htmlFor="full-name" className="block text-sm font-medium text-gray-700 mb-1">{t.fieldFullName}</label>
          <input
            id="full-name"
            {...register("full_name", { validate: (v) => v.trim() !== "" || t.nameRequired })}
            maxLength={100}
            autoComplete="name"
            aria-invalid={!!errors.full_name}
            className="input"
          />
          {errors.full_name && <p className="text-red-600 text-xs mt-1">{errors.full_name.message}</p>}
        </div>

        <div>
          <label htmlFor="area" className="block text-sm font-medium text-gray-700 mb-1">{t.fieldLocation}</label>
          <select id="area" {...register("location")} className="input">
            <option value="">{t.selectArea}</option>
            {ARUBA_AREAS.map((area) => <option key={area} value={area}>{area}</option>)}
          </select>
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">{t.fieldEmail}</label>
          <input id="email" type="email" value={user.email} readOnly className="input bg-gray-50 text-gray-500 cursor-not-allowed" />
          <p className="text-xs text-gray-500 mt-1">{t.emailChangeHint}</p>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-gray-700 mb-2">{t.communications}</legend>
          <ContactNumber
            id="phone"
            label={t.phonePlaceholder}
            icon={<Phone className="w-4 h-4 text-gray-500" aria-hidden />}
            value={numbers.phone}
            onChange={(v) => setNumber("phone", v)}
            isPublic={isPublic.phone}
            onPublicChange={(on) => setIsPublic((prev) => ({ ...prev, phone: on }))}
            publicHint={t.phonePublicTooltip}
          />
          {numbers.phone && numbers.phone !== numbers.whatsapp && (
            <button
              type="button"
              onClick={() => { setValue("whatsapp", numbers.phone, { shouldDirty: true }); setIsPublic(({ phone }) => ({ phone, whatsapp: phone })); }}
              className="flex items-center gap-1 text-xs text-ocean-600 hover:text-ocean-700 font-medium py-1"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden /> {t.sameForWhatsapp}
            </button>
          )}
          <ContactNumber
            id="whatsapp"
            label={t.whatsappPlaceholder}
            icon={<WhatsAppIcon className="w-4 h-4 text-green-600" />}
            value={numbers.whatsapp}
            onChange={(v) => setNumber("whatsapp", v)}
            isPublic={isPublic.whatsapp}
            onPublicChange={(on) => setIsPublic((prev) => ({ ...prev, whatsapp: on }))}
            publicHint={t.whatsappPublicTooltip}
          />
        </fieldset>

        <LanguagePicker spoken={spoken} site={siteLang} onChange={(next, site) => { setSpoken(next); setSiteLang(site); }} />

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? t.saving : t.saveChanges}</button>
          <button type="button" onClick={() => navigate(`/profile/${user.id}`)} className="btn-secondary px-6">{t.cancel}</button>
        </div>
      </form>
    </>
  );
}
