/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ChatMessageItem } from '../components/ChatMessageView';

export const MAX_SAVED_CHATS = 5;
export const SAVED_CHATS_STORAGE_KEY = 'tomekdot_saved_ai_chats_v1';
export const SAVED_CHATS_EVENT = 'tomekdot_saved_chats_changed';

export type SavedChatKind = 'repo' | 'article';

export interface SavedChatSession {
  id: string;
  kind: SavedChatKind;
  targetId: string;
  targetLabel: string;
  title: string;
  messages: ChatMessageItem[];
  savedAt: number;
  updatedAt: number;
}

export interface SaveChatResult {
  ok: boolean;
  reason?: 'limit_reached' | 'empty';
  session?: SavedChatSession;
  sessions: SavedChatSession[];
  replaced?: boolean;
}

function normalizeMessages(messages: ChatMessageItem[]): ChatMessageItem[] {
  return messages
    .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
    .map((m, idx) => ({
      id: m.id || `msg_${idx}_${Date.now()}`,
      role: m.role,
      sender: m.sender,
      text: m.text,
      time: m.time,
      timestamp: m.timestamp,
      provider: m.provider,
      sourcesUsed: Array.isArray(m.sourcesUsed) ? [...m.sourcesUsed] : undefined,
      usage: m.usage ? { ...m.usage } : undefined,
    }));
}

export function deriveSavedChatTitle(
  messages: ChatMessageItem[],
  fallbackLabel: string,
  lang: 'en' | 'pl'
): string {
  const firstUserMsg = messages.find((m) => m.role === 'user' || m.sender === 'user');
  const raw = (firstUserMsg?.text || fallbackLabel || (lang === 'en' ? 'Saved chat' : 'Zapisany czat'))
    .replace(/^#+\s*/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return lang === 'en' ? 'Saved chat' : 'Zapisany czat';
  return raw.length > 68 ? `${raw.slice(0, 65)}...` : raw;
}

export function loadSavedChats(): SavedChatSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_CHATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SavedChatSession[] = parsed
      .filter(
        (item): item is SavedChatSession =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              (item.kind === 'repo' || item.kind === 'article') &&
              typeof item.targetId === 'string' &&
              typeof item.targetLabel === 'string' &&
              typeof item.title === 'string' &&
              Array.isArray(item.messages) &&
              item.messages.length > 0
          )
      )
      .map((item) => ({
        ...item,
        messages: normalizeMessages(item.messages),
        savedAt: typeof item.savedAt === 'number' ? item.savedAt : Date.now(),
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      }))
      .filter((item) => item.messages.length > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SAVED_CHATS);

    return valid;
  } catch {
    return [];
  }
}

export function persistSavedChats(sessions: SavedChatSession[]): SavedChatSession[] {
  const normalized = [...sessions]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_CHATS);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_CHATS_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(SAVED_CHATS_EVENT));
    } catch {
      // ignore quota/storage access errors safely
    }
  }
  return normalized;
}

export function saveOrUpdateChatSession(params: {
  kind: SavedChatKind;
  targetId: string;
  targetLabel: string;
  messages: ChatMessageItem[];
  lang: 'en' | 'pl';
  overwriteId?: string | null;
}): SaveChatResult {
  const cleanMessages = normalizeMessages(params.messages);
  const current = loadSavedChats();
  if (cleanMessages.length === 0) {
    return { ok: false, reason: 'empty', sessions: current };
  }

  const now = Date.now();
  const title = deriveSavedChatTitle(cleanMessages, params.targetLabel, params.lang);

  if (params.overwriteId) {
    const existingIdx = current.findIndex((s) => s.id === params.overwriteId);
    if (existingIdx !== -1) {
      const existing = current[existingIdx];
      const updated: SavedChatSession = {
        ...existing,
        kind: params.kind,
        targetId: params.targetId,
        targetLabel: params.targetLabel,
        title,
        messages: cleanMessages,
        updatedAt: now,
      };
      const next = [updated, ...current.filter((s) => s.id !== existing.id)];
      const persisted = persistSavedChats(next);
      return { ok: true, session: updated, sessions: persisted, replaced: true };
    }
  }

  if (current.length >= MAX_SAVED_CHATS) {
    return { ok: false, reason: 'limit_reached', sessions: current };
  }

  const created: SavedChatSession = {
    id: `chat_${now}_${Math.random().toString(36).slice(2, 7)}`,
    kind: params.kind,
    targetId: params.targetId,
    targetLabel: params.targetLabel,
    title,
    messages: cleanMessages,
    savedAt: now,
    updatedAt: now,
  };

  const persisted = persistSavedChats([created, ...current]);
  return { ok: true, session: created, sessions: persisted, replaced: false };
}

export function deleteSavedChatSession(id: string): SavedChatSession[] {
  const next = loadSavedChats().filter((s) => s.id !== id);
  return persistSavedChats(next);
}

export function restoreDeletedSavedChatSession(session: SavedChatSession): SaveChatResult {
  const current = loadSavedChats();
  if (current.some((s) => s.id === session.id)) {
    return { ok: true, session, sessions: current };
  }
  if (current.length >= MAX_SAVED_CHATS) {
    return { ok: false, reason: 'limit_reached', sessions: current };
  }
  const persisted = persistSavedChats([session, ...current]);
  return { ok: true, session, sessions: persisted };
}

export function subscribeSavedChats(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === SAVED_CHATS_STORAGE_KEY) {
      callback();
    }
  };
  const onCustom = () => callback();
  window.addEventListener('storage', onStorage);
  window.addEventListener(SAVED_CHATS_EVENT, onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(SAVED_CHATS_EVENT, onCustom);
  };
}
