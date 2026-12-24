import { FormEvent, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, Send } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { Conversation, User } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { useAction } from "../../hooks/useAction";
import { initial } from "../../lib/initial";
import StatusBadge from "../StatusBadge";
import { otherPerson } from "./ConversationList";

interface Props {
  conversation: Conversation;
  userId: string;
  draft: string;
  onDraft: (text: string) => void;
  onSend: (body: string) => Promise<void>;
}

/** Back to the list; only phones need it, wider screens show both. */
export function BackToList() {
  const { t } = useLang();
  return (
    <Link to="/messages" aria-label={t.backToMessages} className="md:hidden p-2 -ml-2 shrink-0 text-gray-500 hover:text-ocean-600">
      <ChevronLeft className="w-5 h-5" />
    </Link>
  );
}

export default function Chat({ conversation, userId, draft, onDraft, onSend }: Props) {
  const { t, lang } = useLang();
  const { run, busy, error } = useAction();
  const scroller = useRef<HTMLDivElement>(null);
  const { listing, messages } = conversation;
  const other = otherPerson(conversation, userId);

  // Only the messages scroll: scrolling to an element would move the whole page
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [conversation.id, messages.length]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim() && !busy && await run(() => onSend(draft), t.failedToSendMsg)) onDraft("");
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <div className="p-3 sm:p-4 border-b border-gray-200 bg-gray-50 shrink-0 flex items-center gap-1">
        <BackToList />
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Link to={`/listings/${listing.id}`} className="font-semibold text-gray-900 text-sm truncate hover:text-ocean-600 hover:underline">{listing.title}</Link>
            {listing.status !== "active" && <StatusBadge status={listing.status} className="shrink-0 text-xs px-1.5 py-0.5 font-medium" />}
          </div>
          <div className="text-xs text-gray-500">
            {t.withSeller} <Link to={`/profile/${other.id}`} className="hover:text-ocean-600 hover:underline">{other.full_name || t.unknownUser}</Link>
          </div>
        </div>
      </div>

      <div ref={scroller} className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => {
          const isMine = msg.sender_id === userId;
          return (
            <div key={msg.id} className={`flex items-end gap-2 ${isMine ? "justify-end" : "justify-start"}`}>
              {!isMine && <Avatar user={other} />}
              <div className={`max-w-[80%] md:max-w-[70%] rounded-2xl px-4 py-2 text-sm ${isMine ? "bg-ocean-600 text-white rounded-br-sm" : "bg-gray-100 text-gray-900 rounded-bl-sm"}`}>
                <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                <div className={`text-xs mt-1 ${isMine ? "text-ocean-200" : "text-gray-400"}`}>
                  {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true, locale: lang === "es" ? es : undefined })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={submit} className="p-3 sm:p-4 border-t border-gray-200 shrink-0">
        <div className="flex gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => onDraft(e.target.value)}
            aria-label={t.typeMessage}
            placeholder={t.typeMessage}
            maxLength={5000}
            className="input flex-1 min-w-0 text-base sm:text-sm"
          />
          <button type="submit" disabled={busy || !draft.trim()} aria-label={t.sendMessage} className="btn-primary px-4">
            <Send className="w-4 h-4" />
          </button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </form>
    </div>
  );
}

function Avatar({ user }: { user: User }) {
  return user.avatar_url
    ? <img src={user.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
    : <div className="w-7 h-7 rounded-full bg-ocean-100 text-ocean-600 flex items-center justify-center text-xs font-semibold shrink-0" aria-hidden>{initial(user.full_name)}</div>;
}
