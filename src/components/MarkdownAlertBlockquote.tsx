/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  AlertTriangle,
  Info,
  Lightbulb,
  MessageSquareWarning,
  OctagonAlert,
} from 'lucide-react';

export type GithubAlertType = 'NOTE' | 'TIP' | 'IMPORTANT' | 'WARNING' | 'CAUTION';

const ALERT_MARKER_REGEX = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*\r?\n|[ \t]+|$)/i;

interface AlertExtraction {
  type: GithubAlertType | null;
  cleanedChildren: React.ReactNode;
}

function isWhitespaceTextNode(node: React.ReactNode): boolean {
  return typeof node === 'string' && node.trim().length === 0;
}

function stripAlertFromFirstNode(node: React.ReactNode): {
  type: GithubAlertType | null;
  cleaned: React.ReactNode;
  dropNode: boolean;
} {
  if (typeof node === 'string') {
    const match = node.match(ALERT_MARKER_REGEX);
    if (!match) return { type: null, cleaned: node, dropNode: false };
    const type = match[1].toUpperCase() as GithubAlertType;
    const remainder = node.slice(match[0].length);
    return {
      type,
      cleaned: remainder,
      dropNode: remainder.trim().length === 0,
    };
  }

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      if (isWhitespaceTextNode(node[i])) continue;
      const res = stripAlertFromFirstNode(node[i]);
      if (!res.type) return { type: null, cleaned: node, dropNode: false };
      const next = [...node];
      if (res.dropNode) {
        next.splice(i, 1);
        // Strip leading <br /> if present right after [!WARNING]
        while (
          next.length > i &&
          (isWhitespaceTextNode(next[i]) ||
            (React.isValidElement(next[i]) && next[i].type === 'br'))
        ) {
          next.splice(i, 1);
        }
      } else {
        next[i] = res.cleaned;
      }
      const meaningfulLeft = next.some((item) => !isWhitespaceTextNode(item));
      return { type: res.type, cleaned: next, dropNode: !meaningfulLeft };
    }
    return { type: null, cleaned: node, dropNode: false };
  }

  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    const typeStr = typeof node.type === 'string' ? node.type.toLowerCase() : '';
    const isParagraphLike =
      typeStr === 'p' ||
      typeStr === 'div' ||
      typeof node.type === 'function' ||
      typeof node.type === 'object';
    if (!isParagraphLike || node.props?.children === undefined) {
      return { type: null, cleaned: node, dropNode: false };
    }

    const inner = stripAlertFromFirstNode(node.props.children);
    if (!inner.type) {
      return { type: null, cleaned: node, dropNode: false };
    }
    if (inner.dropNode) {
      return { type: inner.type, cleaned: null, dropNode: true };
    }
    return {
      type: inner.type,
      cleaned: React.cloneElement(node, undefined, inner.cleaned),
      dropNode: false,
    };
  }

  return { type: null, cleaned: node, dropNode: false };
}

export function extractGithubAlert(children: React.ReactNode): AlertExtraction {
  const arr = React.Children.toArray(children);
  for (let i = 0; i < arr.length; i++) {
    const child = arr[i];
    if (isWhitespaceTextNode(child)) continue;

    const stripped = stripAlertFromFirstNode(child);
    if (!stripped.type) {
      return { type: null, cleanedChildren: children };
    }

    const nextArr: React.ReactNode[] = [...arr];
    if (stripped.dropNode) {
      nextArr.splice(i, 1);
    } else {
      nextArr[i] = stripped.cleaned;
    }

    return {
      type: stripped.type,
      cleanedChildren: nextArr,
    };
  }

  return { type: null, cleanedChildren: children };
}

const ALERT_STYLES: Record<
  GithubAlertType,
  {
    containerClass: string;
    titleClass: string;
    labelEn: string;
    labelPl: string;
    Icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  NOTE: {
    containerClass:
      'border border-[#38bdf8]/30 border-l-4 border-l-[#38bdf8] bg-[#38bdf8]/[0.08] text-[var(--text)]',
    titleClass: 'text-[#38bdf8]',
    labelEn: 'Note',
    labelPl: 'Uwaga',
    Icon: Info,
  },
  TIP: {
    containerClass:
      'border border-[#34d399]/30 border-l-4 border-l-[#34d399] bg-[#34d399]/[0.08] text-[var(--text)]',
    titleClass: 'text-[#34d399]',
    labelEn: 'Tip',
    labelPl: 'Wskazówka',
    Icon: Lightbulb,
  },
  IMPORTANT: {
    containerClass:
      'border border-[#a78bfa]/30 border-l-4 border-l-[#a78bfa] bg-[#a78bfa]/[0.08] text-[var(--text)]',
    titleClass: 'text-[#a78bfa]',
    labelEn: 'Important',
    labelPl: 'Ważne',
    Icon: MessageSquareWarning,
  },
  WARNING: {
    containerClass:
      'border border-[#f59e0b]/35 border-l-4 border-l-[#f59e0b] bg-[#f59e0b]/[0.09] text-[var(--text)]',
    titleClass: 'text-[#fbbf24]',
    labelEn: 'Warning',
    labelPl: 'Ostrzeżenie',
    Icon: AlertTriangle,
  },
  CAUTION: {
    containerClass:
      'border border-[#f87171]/35 border-l-4 border-l-[#f87171] bg-[#f87171]/[0.09] text-[var(--text)]',
    titleClass: 'text-[#f87171]',
    labelEn: 'Caution',
    labelPl: 'Uwaga krytyczna',
    Icon: OctagonAlert,
  },
};

export interface MarkdownAlertBlockquoteProps {
  children?: React.ReactNode;
  lang?: 'en' | 'pl';
  blockquoteClassName?: string;
}

/**
 * Renders GitHub-style callout alerts (`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`,
 * `> [!WARNING]`, `> [!CAUTION]`) with accent bar, icon, and header, or falls back
 * cleanly to a normal blockquote when no alert marker is present.
 */
export function MarkdownAlertBlockquote({
  children,
  lang = 'en',
  blockquoteClassName,
}: MarkdownAlertBlockquoteProps) {
  const { type, cleanedChildren } = extractGithubAlert(children);

  if (!type) {
    return <blockquote className={blockquoteClassName}>{children}</blockquote>;
  }

  const conf = ALERT_STYLES[type];
  const { Icon } = conf;

  return (
    <div
      role="note"
      data-alert-type={type.toLowerCase()}
      className={`markdown-alert markdown-alert--${type.toLowerCase()} not-italic my-3.5 px-4 py-3.5 rounded-[8px] font-sans text-[15px] leading-relaxed ${conf.containerClass}`}
    >
      <div className={`flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider mb-1.5 ${conf.titleClass}`}>
        <Icon size={14} className="shrink-0" aria-hidden={true} />
        <span>{lang === 'pl' ? conf.labelPl : conf.labelEn}</span>
      </div>
      <div className="min-w-0 text-[var(--text)] [&>*:last-child]:mb-0">
        {cleanedChildren}
      </div>
    </div>
  );
}

/**
 * Renders inline Markdown links (`[label](https://...)`), inline code (`` `...` ``),
 * bold (`**...**`), and bare `https://...` URLs safely in compact UI banners/hints.
 */
export function InlineRichText({ text }: { text: string }) {
  if (!text) return null;
  const lines = text.split(/\r?\n/);

  const renderSegment = (segment: string, keyPrefix: string): React.ReactNode[] => {
    const tokenRegex = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|`[^`]+`|\*\*[^*]+\*\*|https?:\/\/[^\s"'<>)\]]+)/g;
    const out: React.ReactNode[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    let tokenIdx = 0;

    while ((match = tokenRegex.exec(segment)) !== null) {
      if (match.index > lastIdx) {
        out.push(segment.slice(lastIdx, match.index));
      }
      const token = match[0];
      const k = `${keyPrefix}-${tokenIdx++}`;

      if (token.startsWith('[')) {
        const mdLink = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
        if (mdLink) {
          out.push(
            <a
              key={k}
              href={mdLink[2]}
              target="_blank"
              rel="noopener noreferrer"
              className="text-theme-accent hover:underline font-semibold break-all"
            >
              {mdLink[1]} ↗
            </a>
          );
        } else {
          out.push(token);
        }
      } else if (token.startsWith('`') && token.endsWith('`')) {
        out.push(
          <code
            key={k}
            className="px-1 py-0.5 rounded bg-theme-bg0 border border-theme-border font-mono text-[11px] text-[var(--text)]"
          >
            {token.slice(1, -1)}
          </code>
        );
      } else if (token.startsWith('**') && token.endsWith('**')) {
        out.push(
          <strong key={k} className="font-semibold text-[var(--text)]">
            {token.slice(2, -2)}
          </strong>
        );
      } else if (/^https?:\/\//i.test(token)) {
        const cleanUrl = token.replace(/[.,;!?]+$/, '');
        const trailing = token.slice(cleanUrl.length);
        out.push(
          <React.Fragment key={k}>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-theme-accent hover:underline font-mono text-[11px] break-all"
            >
              {cleanUrl} ↗
            </a>
            {trailing}
          </React.Fragment>
        );
      } else {
        out.push(token);
      }
      lastIdx = tokenRegex.lastIndex;
    }

    if (lastIdx < segment.length) {
      out.push(segment.slice(lastIdx));
    }
    return out;
  };

  return (
    <span className="space-y-1 block">
      {lines.map((line, i) => (
        <span key={i} className="block leading-relaxed break-words">
          {renderSegment(line, `l${i}`)}
        </span>
      ))}
    </span>
  );
}
