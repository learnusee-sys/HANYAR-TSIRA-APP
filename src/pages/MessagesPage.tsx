import { useCallback, useEffect, useState } from 'react';
import { FileText, Paperclip, Plus, Search, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase, uploadStorageFile } from '../lib/supabase';
import type { Conversation, DirectMessage, MessageAttachment, Profile } from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

function SignedAttachment({ att }: { att: MessageAttachment }) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.storage
      .from('chat-attachments')
      .createSignedUrl(att.file_url, 3600)
      .then(({ data }) => {
        if (active && data?.signedUrl) {
          setSignedUrl(data.signedUrl);
        }
      });
    return () => {
      active = false;
    };
  }, [att.file_url]);

  if (!signedUrl) {
    return <span className="text-xs text-[#BDBDBD]">Loading attachment...</span>;
  }

  if (att.mime_type?.startsWith('image/')) {
    return (
      <a href={signedUrl} target="_blank" rel="noreferrer" className="block mt-2">
        <img src={signedUrl} alt={att.file_name || 'Attachment'} className="max-h-52 rounded-lg object-cover" />
      </a>
    );
  }

  return (
    <a
      href={signedUrl}
      target="_blank"
      rel="noreferrer"
      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#0B0B0B] px-3 py-1.5 text-xs text-[#FFA500] hover:underline"
    >
      <FileText className="h-3.5 w-3.5" />
      <span>{att.file_name || 'Attachment'}</span>
    </a>
  );
}

export function MessagesPage({
  initialConversationId,
}: {
  initialConversationId: string | null;
}) {
  const { user, t, requireAuth } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  // New conversation picker
  const [showNewModal, setShowNewModal] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberResults, setMemberResults] = useState<Profile[]>([]);

  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
    }
  }, [initialConversationId]);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    const { data: myParts } = await supabase
      .from('conversation_participants')
      .select('conversation_id')
      .eq('user_id', user.id);

    const convIds = ((myParts || []) as { conversation_id: string }[]).map((p) => p.conversation_id);
    if (convIds.length === 0) {
      setConversations([]);
      return;
    }

    const [convRes, allPartsRes] = await Promise.all([
      supabase
        .from('conversations')
        .select('*')
        .in('id', convIds)
        .order('last_message_at', { ascending: false, nullsFirst: false }),
      supabase
        .from('conversation_participants')
        .select('conversation_id, user_id, profile:profiles(*)')
        .in('conversation_id', convIds),
    ]);

    const otherByConv: Record<string, Profile | null> = {};
    for (const row of (allPartsRes.data || []) as unknown as {
      conversation_id: string;
      user_id: string;
      profile: Profile | null;
    }[]) {
      if (row.user_id !== user.id) {
        otherByConv[row.conversation_id] = row.profile;
      }
    }

    const list = ((convRes.data as Conversation[]) || []).map((c) => ({
      ...c,
      other_participant: otherByConv[c.id] || null,
    }));
    setConversations(list);
    if (!activeConvId && list.length > 0) {
      setActiveConvId(list[0].id);
    }
  }, [user, activeConvId]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const loadMessages = useCallback(async (convId: string) => {
    const { data } = await supabase
      .from('direct_messages')
      .select('*, attachments:message_attachments(*), sender:profiles(*)')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true })
      .limit(100);
    setMessages((data as DirectMessage[]) || []);
  }, []);

  useEffect(() => {
    if (!activeConvId || !user) {
      setMessages([]);
      return;
    }
    void loadMessages(activeConvId);

    const sub = supabase
      .channel(`ht_dm_${activeConvId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'direct_messages',
          filter: `conversation_id=eq.${activeConvId}`,
        },
        (payload) => {
          const incoming = payload.new as DirectMessage;
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
          void loadConversations();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(sub);
    };
  }, [activeConvId, user, loadMessages, loadConversations]);

  useEffect(() => {
    if (!showNewModal || !user) return;
    const q = memberSearch.trim();
    let req = supabase
      .from('profiles')
      .select('*')
      .neq('id', user.id)
      .eq('is_suspended', false)
      .limit(15);
    if (q) {
      req = req.or(`full_name.ilike.%${q}%,username.ilike.%${q}%`);
    }
    req.then(({ data }) => setMemberResults((data as Profile[]) || []));
  }, [showNewModal, memberSearch, user]);

  const startConversationWith = async (targetUserId: string) => {
    if (!user) return;
    const { data: myParts } = await supabase
      .from('conversation_participants')
      .select('conversation_id')
      .eq('user_id', user.id);
    const myConvIds = ((myParts || []) as { conversation_id: string }[]).map((p) => p.conversation_id);

    if (myConvIds.length > 0) {
      const { data: shared } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .in('conversation_id', myConvIds)
        .eq('user_id', targetUserId)
        .limit(1)
        .maybeSingle();
      if (shared?.conversation_id) {
        setShowNewModal(false);
        setActiveConvId(shared.conversation_id);
        return;
      }
    }

    const { data: createdConv } = await supabase
      .from('conversations')
      .insert({ is_group: false, created_by: user.id })
      .select('*')
      .single();

    if (createdConv) {
      const convId = (createdConv as Conversation).id;
      await supabase.from('conversation_participants').insert([
        { conversation_id: convId, user_id: user.id },
        { conversation_id: convId, user_id: targetUserId },
      ]);
      setShowNewModal(false);
      await loadConversations();
      setActiveConvId(convId);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeConvId || (!text.trim() && !attachmentFile)) return;
    setSending(true);

    const { data: msgRow, error } = await supabase
      .from('direct_messages')
      .insert({
        conversation_id: activeConvId,
        sender_id: user.id,
        body: text.trim() || null,
        message_type: attachmentFile
          ? attachmentFile.type.startsWith('image/')
            ? 'image'
            : 'file'
          : 'text',
      })
      .select('*')
      .single();

    if (!error && msgRow) {
      const msg = msgRow as DirectMessage;
      if (attachmentFile) {
        const cleanName = attachmentFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${activeConvId}/${user.id}/${Date.now()}_${cleanName}`;
        const up = await uploadStorageFile('chat-attachments', path, attachmentFile);
        if (!up.error) {
          const { data: attData } = await supabase
            .from('message_attachments')
            .insert({
              message_id: msg.id,
              file_url: up.path,
              file_name: attachmentFile.name,
              mime_type: attachmentFile.type || 'application/octet-stream',
              file_size_bytes: attachmentFile.size,
            })
            .select('*')
            .single();
          if (attData) {
            msg.attachments = [attData as MessageAttachment];
          }
        }
      }
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setText('');
      setAttachmentFile(null);
      void loadConversations();
    }
    setSending(false);
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#333333] bg-[#171717] p-10 text-center space-y-4">
        <p className="text-sm text-[#BDBDBD]">{t.auth.signInRequiredDesc}</p>
        <button
          type="button"
          onClick={() => requireAuth()}
          className="rounded-xl bg-[#FFA500] px-6 py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
        >
          {t.auth.signInWithGoogle}
        </button>
      </div>
    );
  }

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
          {t.social.messagesTitle}
        </h1>
        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFA500] px-4 py-2 text-xs font-bold text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.social.newConversation}</span>
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr] min-h-[65vh]">
        {/* Conversation List */}
        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3 space-y-1.5 overflow-y-auto max-h-[68vh]">
          {conversations.length === 0 ? (
            <p className="p-4 text-xs text-[#737373] dark:text-[#BDBDBD]">
              {t.social.noConversations}
            </p>
          ) : (
            conversations.map((c) => {
              const selected = c.id === activeConvId;
              const name = c.other_participant?.full_name || c.title || 'Conversation';
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={`w-full flex items-center gap-3 rounded-xl p-2.5 text-start transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#FFA500]/15 border border-[#FFA500]'
                      : 'hover:bg-[#F5F5F5] dark:hover:bg-[#0B0B0B]'
                  }`}
                >
                  <img
                    src={c.other_participant?.avatar_url || LOGO_SRC}
                    alt={name}
                    className="h-10 w-10 rounded-full object-cover bg-[#0B0B0B] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
                      {name}
                    </p>
                    <p className="truncate text-xs text-[#737373] dark:text-[#BDBDBD]">
                      {c.last_message_preview || 'Start chatting'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Active Message Thread */}
        <div className="flex flex-col rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] overflow-hidden max-h-[68vh]">
          {activeConv ? (
            <>
              <div className="flex items-center gap-3 border-b border-[#E5E5E5] dark:border-[#333333] px-4 py-3">
                <img
                  src={activeConv.other_participant?.avatar_url || LOGO_SRC}
                  alt={activeConv.other_participant?.full_name || 'Member'}
                  className="h-9 w-9 rounded-full object-cover bg-[#0B0B0B]"
                />
                <div>
                  <p className="text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
                    {activeConv.other_participant?.full_name || activeConv.title || 'Chat'}
                  </p>
                  {activeConv.other_participant?.username && (
                    <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">
                      @{activeConv.other_participant.username}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => {
                  const mine = m.sender_id === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          mine
                            ? 'bg-[#FFA500] text-[#0B0B0B]'
                            : 'bg-[#F0F0F0] dark:bg-[#0B0B0B] text-[#0B0B0B] dark:text-[#FFFFFF] border border-[#E5E5E5] dark:border-[#333333]'
                        }`}
                      >
                        {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                        {m.attachments?.map((att) => (
                          <SignedAttachment key={att.id} att={att} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-[#E5E5E5] dark:border-[#333333] p-3"
              >
                <label className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E5E5E5] dark:border-[#333333] text-[#525252] dark:text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer">
                  <Paperclip className="h-4 w-4" />
                  <input
                    type="file"
                    onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={attachmentFile ? `${attachmentFile.name} — add note...` : t.social.typeMessage}
                  className="flex-1 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#0B0B0B] px-3.5 py-2 text-sm text-[#0B0B0B] dark:text-[#FFFFFF] focus:border-[#FFA500] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFA500] px-4 py-2.5 text-xs font-bold text-[#0B0B0B] hover:bg-[#F28C00] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>{t.social.send}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#737373] dark:text-[#BDBDBD]">
              {t.social.noConversations}
            </div>
          )}
        </div>
      </div>

      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
                {t.social.newConversation}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#BDBDBD]" />
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder={t.social.searchUsersPlaceholder}
                className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] py-2 ps-9 pe-3 text-sm text-[#FFFFFF]"
              />
            </div>
            <div className="max-h-64 overflow-y-auto space-y-2">
              {memberResults.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void startConversationWith(m.id)}
                  className="w-full flex items-center gap-3 rounded-xl border border-[#333333] bg-[#0B0B0B] p-2.5 text-start hover:border-[#FFA500] cursor-pointer"
                >
                  <img
                    src={m.avatar_url || LOGO_SRC}
                    alt={m.full_name || 'Member'}
                    className="h-9 w-9 rounded-full object-cover"
                  />
                  <div>
                    <p className="text-sm font-bold text-[#FFFFFF]">{m.full_name || 'Member'}</p>
                    {m.username && <p className="text-xs text-[#BDBDBD]">@{m.username}</p>}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
