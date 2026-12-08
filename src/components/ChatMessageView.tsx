/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check, Bot, User, Terminal } from 'lucide-react';
import { MarkdownAlertBlockquote } from './MarkdownAlertBlockquote';

export interface ChatMessageItem {
  id?: string;
  role?: 'user' | 'assistant' | 'system';
  sender?: 'user' | 'assistant';
  text: string;
  time?: string;
  timestamp?: string;
  provider?: string;
  sourcesUsed?: string[];
  usage?: {
    promptTokens?: number;
    candidatesTokens?: number;
    totalTokens: number;
  };
}

interface ChatMessageViewProps {
  message: ChatMessageItem;
  lang: 'en' | 'pl';
}

function CodeBlockWithCopy({
  children,
  className,
  lang = 'en',
}: {
  children: React.ReactNode;
  className?: string;
  lang?: 'en' | 'pl';
}) {
  const [copied, setCopied] = useState(false);
  const [isWrapped, setIsWrapped] = useState(true);
  const rawCode = String(children || '').replace(/\n$/, '');
  const langMatch = /language-([\w-]+)/.exec(className || '');
  const langTag = langMatch ? langMatch[1].toUpperCase() : 'CODE';

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rawCode) return;
    navigator.clipboard.writeText(rawCode).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <div className="codeblock my-2.5 shadow-sm">
      <div className="codeblock__bar select-none">
        <span className="codeblock__label">
          <Terminal size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate">CODE / {langTag}</span>
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsWrapped((prev) => !prev)}
            aria-pressed={isWrapped}
            className="codeblock__btn"
          >
            {lang === 'en' ? 'WRAP' : 'ZAWIJAJ'}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="codeblock__btn"
          >
            {copied ? (
              <>
                <Check size={12} className="text-[#4ade80]" aria-hidden="true" />
                <span className="text-[#4ade80]">{lang === 'en' ? 'Copied' : 'Skopiowano'}</span>
              </>
            ) : (
              <>
                <Copy size={12} aria-hidden="true" />
                <span>{lang === 'en' ? 'COPY' : 'KOPIUJ'}</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre className={isWrapped ? 'is-wrapped whitespace-pre-wrap break-words' : 'whitespace-pre'}>
        <code translate="no" className="block notranslate [white-space:inherit]">
          {children}
        </code>
      </pre>
    </div>
  );
}

export default function ChatMessageView({ message, lang }: ChatMessageViewProps) {
  const [copiedMsg, setCopiedMsg] = useState(false);

  const isUser = message.role === 'user' || message.sender === 'user';
  const isSystem = message.role === 'system';
  const timeStr = message.time || message.timestamp || '';

  const handleCopyMessage = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(message.text);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  return (
    <div
      className={`border rounded-[8px] transition-all min-w-0 ${
        isUser
          ? 'bg-theme-accent/[0.12] border-theme-accent/60 p-3 sm:p-3.5 text-[var(--text)] shadow-sm ml-auto max-w-[92%] sm:max-w-[85%]'
          : isSystem
          ? 'bg-theme-bg2 border-theme-border border-l-[3px] border-l-theme-accent p-2.5 sm:p-3 text-[var(--text)] text-xs'
          : 'bg-theme-bg2 border-theme-border p-3 sm:p-4 text-[var(--text)] shadow-sm w-full'
      }`}
    >
      {/* Header bar: Sender, Badges, Time, Copy Button */}
      <div className="flex items-center justify-between text-[11px] text-[var(--text-dim)] border-b border-theme-border pb-1.5 mb-2 gap-2 flex-wrap min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider text-[11px]">
            {isUser ? (
              <>
                <User size={12} className="text-theme-accent shrink-0" />
                <span className="text-[var(--text)]">{lang === 'en' ? 'YOU' : 'TY'}</span>
              </>
            ) : isSystem ? (
              <>
                <Terminal size={12} className="text-theme-accent shrink-0" />
                <span className="text-theme-accent">SYSTEM</span>
              </>
            ) : (
              <>
                <Bot size={13} className="text-[#c084fc] shrink-0" />
                <span className="text-[var(--text)]">{lang === 'en' ? 'AI ASSISTANT' : 'ASYSTENT AI'}</span>
              </>
            )}
          </span>

          {message.provider && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-theme-bg1 border border-theme-border text-[var(--text-dim)] text-[11px] font-mono tracking-tight shrink-0">
              {message.provider}
            </span>
          )}

          {message.usage && message.usage.totalTokens > 0 && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-theme-bg1 border border-theme-border text-[var(--text)] text-[11px] font-mono tracking-tight shrink-0 tabular-nums">
              {message.usage.totalTokens.toLocaleString()} tok
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto font-mono text-[11px] text-[var(--text-dim)]">
          {timeStr && <span className="tabular-nums">{timeStr}</span>}
          {!isUser && !isSystem && (
            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-theme-bg1 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text-dim)] hover:text-[var(--text)] transition-colors cursor-pointer text-[11px]"
              data-tip={lang === 'en' ? 'Copy response text' : 'Kopiuj treść odpowiedzi'}
              aria-label={lang === 'en' ? 'Copy response text' : 'Kopiuj treść odpowiedzi'}
            >
              {copiedMsg ? <Check size={10} className="text-[#4ade80]" /> : <Copy size={10} />}
              <span>{copiedMsg ? (lang === 'en' ? 'Copied' : 'Skopiowano') : (lang === 'en' ? 'Copy' : 'Kopiuj')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Message Body */}
      <div className="prose prose-invert max-w-[70ch] text-[14px] leading-[1.65] font-sans text-[var(--text)] space-y-2.5 select-text break-words min-w-0">
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ node, ...props }) => (
              <h1 className="text-base sm:text-lg font-bold font-sans text-[var(--text)] border-b border-theme-border pb-1.5 mt-3 mb-2 break-words [text-wrap:balance]" {...props} />
            ),
            h2: ({ node, ...props }) => (
              <h2 className="text-[15px] sm:text-base font-semibold font-sans text-[var(--text)] border-b border-theme-border pb-1 mt-3 mb-1.5 break-words [text-wrap:balance]" {...props} />
            ),
            h3: ({ node, ...props }) => (
              <h3 className="text-sm font-semibold font-sans text-theme-accent mt-2.5 mb-1 break-words" {...props} />
            ),
            h4: ({ node, ...props }) => (
              <h4 className="text-sm font-semibold text-[var(--text)] mt-2 mb-1 break-words" {...props} />
            ),
            p: ({ node, ...props }) => (
              <p className="mb-2.5 leading-[1.65] text-[var(--text)] font-sans break-words last:mb-0" {...props} />
            ),
            ul: ({ node, ...props }) => (
              <ul className="my-2 space-y-1.5 list-disc list-outside pl-6 text-[var(--text)] text-[14px] leading-[1.65] marker:text-theme-accent font-sans" {...props} />
            ),
            ol: ({ node, ...props }) => (
              <ol className="my-2 space-y-1.5 list-decimal list-outside pl-7 text-[var(--text)] text-[14px] leading-[1.65] marker:text-theme-accent font-mono" {...props} />
            ),
            li: ({ node, ...props }) => (
              <li className="pl-0.5 font-sans break-words leading-[1.65]" {...props} />
            ),
            strong: ({ node, ...props }) => (
              <strong className="text-[var(--text)] font-semibold" {...props} />
            ),
            em: ({ node, ...props }) => (
              <em className="text-[var(--text-dim)] italic" {...props} />
            ),
            blockquote: ({ children }) => (
              <MarkdownAlertBlockquote
                lang={lang}
                blockquoteClassName="border-l-2 border-theme-accent/60 bg-theme-bg1/80 pl-3 pr-2 py-1.5 my-2 italic text-[var(--text)] text-xs font-sans rounded-none"
              >
                {children}
              </MarkdownAlertBlockquote>
            ),
            code: ({ node, inline, className, children, ...props }: any) => {
              const isInline = inline || (!className && typeof children === 'string' && !children.includes('\n'));
              if (isInline) {
                return (
                  <code
                    translate="no"
                    className="px-1.5 py-0.5 bg-theme-bg1 text-[#7dd3fc] border border-theme-border font-mono text-[11px] rounded-[4px] break-words notranslate"
                    {...props}
                  >
                    {children}
                  </code>
                );
              }
              return (
                <CodeBlockWithCopy className={className} lang={lang}>
                  {children}
                </CodeBlockWithCopy>
              );
            },
            pre: ({ node, children, ...props }: any) => {
              return <div className="min-w-0 max-w-full" {...props}>{children}</div>;
            },
            table: ({ node, ...props }) => (
              <div className="overflow-x-auto my-3 border border-theme-border bg-theme-bg0 rounded-[6px] max-w-full">
                <table className="w-full text-left border-collapse text-xs font-sans" {...props} />
              </div>
            ),
            thead: ({ node, ...props }) => (
              <thead className="bg-theme-bg2 border-b border-theme-border text-[var(--text)] font-mono text-[11px] uppercase" {...props} />
            ),
            tbody: ({ node, ...props }) => (
              <tbody className="divide-y divide-theme-border" {...props} />
            ),
            tr: ({ node, ...props }) => (
              <tr className="hover:bg-theme-bg3/40 transition-colors" {...props} />
            ),
            th: ({ node, ...props }) => (
              <th className="px-3 py-1.5 font-semibold border-r border-theme-border last:border-0" {...props} />
            ),
            td: ({ node, ...props }) => (
              <td className="px-3 py-1.5 border-r border-theme-border last:border-0 text-[var(--text)]" {...props} />
            ),
            a: ({ node, href, children, ...props }) => {
              const trimmedHref = href?.trim() || '';
              const safeHref = (trimmedHref && !/^file:/i.test(trimmedHref)) ? trimmedHref : '#';
              return (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-theme-accent hover:text-[var(--text)] underline decoration-dotted font-mono text-xs break-words"
                  {...props}
                >
                  {children}
                </a>
              );
            },
            hr: () => <hr className="my-3 border-theme-border" />,
          }}
        >
          {message.text.replace(/file:\/\/\/[^\s\)"'>]*/gi, '#').replace(/file:\/\/[^\s\)"'>]*/gi, '#')}
        </Markdown>
      </div>

      {/* Sources Used Badges if provided */}
      {message.sourcesUsed && message.sourcesUsed.length > 0 && (
        <div className="mt-2.5 pt-2 border-t border-theme-border flex items-center gap-1.5 flex-wrap text-[11px] text-[var(--text-dim)] font-mono">
          <span className="text-[var(--text)] font-bold uppercase">{lang === 'en' ? 'Sources:' : 'Źródła:'}</span>
          {message.sourcesUsed.map((src, i) => (
            <span key={i} className="px-1.5 py-0.5 bg-theme-bg1 border border-theme-border text-[var(--text-dim)]">
              {src}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
