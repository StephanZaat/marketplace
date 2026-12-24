import { ChangeEvent, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import api, { UserMe } from "../../api";
import { useAuth } from "../../contexts/AuthContext";
import { useLang } from "../../contexts/LanguageContext";
import { apiErrorMessage } from "../../lib/apiError";
import { initial } from "../../lib/initial";
import { shrinkPhoto, UnreadablePhoto } from "../../lib/shrinkPhoto";

/** The profile picture: add, change or remove. Saved immediately. */
export default function AvatarSection({ user }: { user: UserMe }) {
  const { updateUser } = useAuth();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (request: () => Promise<{ data: UserMe }>, done: string, failed: string) => {
    setBusy(true);
    try {
      updateUser((await request()).data);
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof UnreadablePhoto ? `${failed}: ${t.heicUnreadable}` : apiErrorMessage(err, failed));
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void run(async () => {
      const form = new FormData();
      form.append("file", await shrinkPhoto(file));
      return api.post<UserMe>("/users/me/avatar", form);
    }, t.avatarUpdated, t.failedToUploadAvatar);
  };

  return (
    <div className="card p-6 mb-5 flex items-center gap-5">
      {user.avatar_url ? (
        <img src={user.avatar_url} alt="" className="shrink-0 w-20 h-20 rounded-full object-cover" />
      ) : (
        <div aria-hidden className="shrink-0 w-20 h-20 rounded-full bg-ocean-100 text-ocean-600 flex items-center justify-center text-3xl font-bold">
          {initial(user.full_name)}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <h2 className="text-sm font-medium text-gray-900 mb-1">{t.profilePicture}</h2>
        <p className="text-xs text-gray-500 mb-3">{t.profilePictureHint}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="btn-secondary text-xs py-2 px-3 gap-1.5">
            <Camera className="w-3.5 h-3.5" aria-hidden />
            {busy ? t.uploadingAvatar : user.avatar_url ? t.changeAvatar : t.uploadAvatar}
          </button>
          {user.avatar_url && (
            <button
              type="button"
              onClick={() => run(() => api.delete<UserMe>("/users/me/avatar"), t.avatarRemoved, t.failedToRemoveAvatar)}
              disabled={busy}
              className="text-xs py-2 px-3 text-red-600 hover:text-red-700 flex items-center gap-1 font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden /> {t.removeAvatar}
            </button>
          )}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={t.profilePicture} onChange={handleFile} />
    </div>
  );
}
