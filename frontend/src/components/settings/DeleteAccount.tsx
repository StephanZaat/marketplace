import { FormEvent, startTransition, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../../api";
import { useAuth } from "../../contexts/AuthContext";
import { useLang } from "../../contexts/LanguageContext";
import { apiErrorMessage } from "../../lib/apiError";
import Modal from "../Modal";

/** Delete the account for good, after typing the email address. */
export default function DeleteAccount({ email }: { email: string }) {
  const { logout } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmed = typed.trim().toLowerCase() === email.toLowerCase();

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTyped("");
    setError(null);
  };

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.delete("/users/me");
      // Both in one go: with only the logout done, this page would ask to log in
      startTransition(() => { navigate("/"); logout(); });
      toast.success(t.accountDeleted);
    } catch (err) {
      setError(apiErrorMessage(err, t.deleteAccountFailed));
      setBusy(false);
    }
  };

  return (
    <div className="mt-8 text-center">
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-red-600 hover:underline py-2">{t.deleteAccount}</button>
      {open && (
        <Modal title={`${t.deleteAccount}?`} onClose={close} error={error}>
          <form onSubmit={handleDelete} className="space-y-4 text-left">
            <p className="text-sm text-gray-600">{t.deleteAccountText}</p>
            <div>
              <label htmlFor="delete-email" className="block text-sm font-medium text-gray-700 mb-1">{t.deleteAccountConfirm}</label>
              <input id="delete-email" type="email" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={email} autoComplete="off" className="input" />
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={!confirmed || busy} className="btn-primary flex-1 whitespace-nowrap bg-red-600 hover:bg-red-700">
                {busy ? t.deletingAccount : t.deleteAccountButton}
              </button>
              <button type="button" onClick={close} disabled={busy} className="btn-secondary">{t.cancel}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
