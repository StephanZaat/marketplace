import { useCallback, useEffect, useRef, useState } from "react";
import api, { Conversation, Message } from "../api";
import { apiStatus } from "../lib/apiError";

const REFRESH_MS = 20_000;
/** Sent when a chat was opened, so the header can update its unread number. */
export const CHAT_READ = "marketplace:chat-read";

/**
 * All conversations plus the open one. The open one is fetched by its id, because
 * that is what marks it as read, and both are refreshed while the page is visible.
 */
export function useConversations(openId: string | undefined) {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [listFailed, setListFailed] = useState(false);
  const [open, setOpen] = useState<Conversation | null>(null);
  const [openError, setOpenError] = useState<"missing" | "failed" | null>(null);
  const sent = useRef(0); // an answer requested before sending doesn't hold the new message yet

  const loadList = useCallback(async () => {
    const before = sent.current;
    setListFailed(false);
    try {
      const { data } = await api.get<Conversation[]>("/messages");
      if (before === sent.current) setList(data);
    } catch {
      setListFailed(true);
    }
  }, []);

  const show = useCallback((conversation: Conversation) => {
    setOpen(conversation);
    setList((all) => all?.map((c) => (c.id === conversation.id ? conversation : c)) ?? null);
  }, []);

  const loadOpen = useCallback(async (isOutdated: () => boolean = () => false) => {
    if (!openId) return;
    const before = sent.current;
    try {
      const { data } = await api.get<Conversation>(`/messages/${openId}`);
      if (isOutdated() || before !== sent.current) return;
      setOpenError(null);
      show(data);
    } catch (err) {
      if (!isOutdated()) setOpenError([403, 404].includes(apiStatus(err) ?? 0) ? "missing" : "failed");
    }
  }, [openId, show]);

  // The open one first: then the list already counts it as read
  useEffect(() => {
    let outdated = false;
    setOpenError(null);
    loadOpen(() => outdated).then(() => {
      if (openId) window.dispatchEvent(new Event(CHAT_READ));
      if (!outdated) loadList();
    });
    const timer = setInterval(() => {
      if (!document.hidden) loadOpen(() => outdated).then(() => { if (!outdated) loadList(); });
    }, REFRESH_MS);
    return () => { outdated = true; clearInterval(timer); };
  }, [openId, loadOpen, loadList]);

  const send = async (conversation: Conversation, body: string) => {
    const { data } = await api.post<Message>(`/messages/${conversation.id}`, { body });
    sent.current += 1;
    show({ ...conversation, messages: [...conversation.messages, data] });
  };

  // Until its own answer is in, show what the list knows
  const current = open?.id === openId ? open : list?.find((c) => c.id === openId) ?? null;
  return { list, listFailed, current, openError, send, reloadList: loadList, reloadOpen: () => loadOpen() };
}
