import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import LoadError from "../components/LoadError";
import RatingPrompt from "../components/RatingPrompt";
import Chat, { BackToList } from "../components/messages/Chat";
import ConversationList from "../components/messages/ConversationList";
import { useAuth } from "../contexts/AuthContext";
import { useLang } from "../contexts/LanguageContext";
import { useConversations } from "../hooks/useConversations";

/** Phones show the list or a chat (/messages/:convId), wider screens show both. */
export default function Messages() {
  const { convId } = useParams<{ convId?: string }>();
  const { user } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const { list, listFailed, current, openError, send, reloadList, reloadOpen } = useConversations(convId);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // With both visible, an empty right half is a waste: open the newest
  const newest = list?.[0]?.id;
  useEffect(() => {
    if (!convId && newest && window.matchMedia("(min-width: 768px)").matches) navigate(`/messages/${newest}`, { replace: true });
  }, [convId, newest, navigate]);

  if (!user) return null;

  const chat = current ? (
    <Chat
      key={current.id}
      conversation={current}
      userId={user.id}
      draft={drafts[current.id] ?? ""}
      onDraft={(text) => setDrafts((all) => ({ ...all, [current.id]: text }))}
      onSend={(body) => send(current, body)}
    />
  ) : (
    <div className="flex-1 flex flex-col">
      <div className="p-3 md:hidden"><BackToList /></div>
      <div className="flex-1 flex items-center justify-center p-4 text-center text-gray-400">
        {openError === "missing" ? t.conversationNotFound
          : openError ? <LoadError onRetry={reloadOpen} />
          : convId ? t.loading : t.selectConversation}
      </div>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-0 sm:px-6 lg:px-8 sm:py-8">
      <RatingPrompt />
      <h1 className={`text-2xl font-bold text-gray-900 px-4 sm:px-0 my-4 sm:mt-0 sm:mb-6 ${convId ? "hidden md:block" : ""}`}>{t.messagesTitle}</h1>

      {!list && !convId ? (
        listFailed ? <LoadError onRetry={reloadList} /> : <p className="py-16 text-center text-gray-400">{t.loading}</p>
      ) : list?.length === 0 && !convId ? (
        <div className="card p-12 text-center text-gray-400">
          <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-30" aria-hidden />
          <p>{t.noConversations}</p>
          <p className="text-sm mt-1">{t.noConversationsHint}</p>
        </div>
      ) : (
        <div className={`card overflow-hidden flex max-sm:rounded-none max-sm:border-x-0 ${convId ? "h-[calc(100dvh-4rem)] sm:h-[calc(100dvh-8rem)]" : "min-h-96"} md:h-[600px]`}>
          <div className={`w-full md:w-72 md:border-r border-gray-200 overflow-y-auto shrink-0 ${convId ? "hidden md:block" : ""}`}>
            <ConversationList conversations={list ?? []} userId={user.id} openId={convId} onOpen={(id) => navigate(`/messages/${id}`)} />
          </div>
          <div className={`flex-1 min-w-0 ${convId ? "flex" : "hidden md:flex"}`}>{chat}</div>
        </div>
      )}
    </div>
  );
}
