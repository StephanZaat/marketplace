import { Conversation } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { initial } from "../../lib/initial";

interface Props {
  conversations: Conversation[];
  userId: string;
  openId?: string;
  onOpen: (id: string) => void;
}

/** The person on the other side. */
export function otherPerson(conversation: Conversation, userId: string) {
  return userId === conversation.buyer_id ? conversation.seller : conversation.buyer;
}

export default function ConversationList({ conversations, userId, openId, onOpen }: Props) {
  const { t } = useLang();
  return (
    <>
      {conversations.map((conv) => {
        const other = otherPerson(conv, userId);
        const last = conv.messages[conv.messages.length - 1];
        const unread = conv.id === openId ? 0 : conv.unread_count;
        return (
          <button
            key={conv.id}
            type="button"
            onClick={() => onOpen(conv.id)}
            aria-current={openId === conv.id}
            className={`w-full text-left p-4 border-b border-gray-100 hover:bg-gray-50 transition-colors ${openId === conv.id ? "bg-ocean-50 border-ocean-100" : ""}`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-ocean-100 text-ocean-600 flex items-center justify-center font-semibold text-sm shrink-0" aria-hidden>
                {initial(other.full_name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm text-gray-900 truncate">{other.full_name || t.unknownUser}</span>
                  {unread > 0 && (
                    <span className="ml-2 min-w-[18px] h-[18px] rounded-full bg-ocean-600 text-white text-xs flex items-center justify-center px-1">{unread}</span>
                  )}
                </div>
                <div className="text-xs text-gray-500 truncate mt-0.5">{conv.listing.title}</div>
                {last && <div className="text-xs text-gray-400 truncate mt-0.5">{last.body}</div>}
              </div>
            </div>
          </button>
        );
      })}
    </>
  );
}
