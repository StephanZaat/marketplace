import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import toast from "react-hot-toast";
import api, { Conversation, ListingDetail } from "../../api";
import { useAuth } from "../../contexts/AuthContext";
import { useLang } from "../../contexts/LanguageContext";
import { useAction } from "../../hooks/useAction";
import { loginUrl } from "../../lib/loginRedirect";

/** First message to a seller. */
export default function MessageForm({ listing }: { listing: ListingDetail }) {
  const { user, loading } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const { run, busy, error } = useAction();
  const [written, setWritten] = useState<string | null>(null);

  const firstName = (listing.seller.full_name ?? "").trim().split(/\s+/)[0];
  const greeting = firstName ? t.messageHello.replace("{name}", () => firstName) : t.messageHelloNoName;
  const body = written ?? `${greeting}\n${t.messageInterest.replace("{title}", () => listing.title)}`;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    let conversation = "";
    const ok = await run(async () => {
      conversation = (await api.post<Conversation>(`/messages/start/${listing.id}`, { body })).data.id;
    }, t.failedToSendMessage, { 400: t.noLongerAvailable });
    if (ok) {
      toast.success(t.messageSent);
      navigate(`/messages/${conversation}`);
    }
  };

  return (
    <form onSubmit={send} className="space-y-2">
      {listing.status === "reserved" && <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">{t.reservedNote}</p>}
      <textarea
        aria-label={t.message}
        value={body}
        onChange={(e) => setWritten(e.target.value)}
        rows={4}
        maxLength={5000}
        disabled={!user}
        className="input resize-none text-sm disabled:opacity-60 disabled:cursor-not-allowed"
      />
      {user || loading ? (
        <button type="submit" disabled={!user || busy || !body.trim()} className="btn-primary w-full">
          <MessageCircle className="w-4 h-4" /> {busy ? t.sending2 : t.sendMessage2}
        </button>
      ) : (
        <Link to={loginUrl(`/listings/${listing.id}`)} className="btn-primary w-full">
          <MessageCircle className="w-4 h-4" /> {t.logInToSend}
        </Link>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
