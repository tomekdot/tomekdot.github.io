import React from 'react';

interface FlareHuntFlowGraphProps {
  lang: 'en' | 'pl';
}

export default function FlareHuntFlowGraph({ lang }: FlareHuntFlowGraphProps) {
  const isPl = lang === 'pl';

  const copy = {
    caption: isPl
      ? 'Przepływ zapisu i adaptacyjnego odpytywania'
      : 'Claim write path & adaptive HUD polling',
    writeBadge: isPl ? 'Zapis (Trigger)' : 'Write (Claim)',
    readBadge: isPl ? 'Odczyt (Polling)' : 'Read (Poll)',
    triggerTitle: 'MediaTracker Trigger',
    triggerSub: isPl ? 'Klip w grze · cichy zapis' : 'In-game clip · silent',
    claimTitle: '/ml/claim',
    claimSub: 'idempotent + retry',
    d1Title: 'Cloudflare D1',
    d1Sub: 'quest, round, token, login',
    hudTitle: isPl ? 'Panel HUD (/flare.xml)' : 'Top HUD Panel (/flare.xml)',
    hudSub: isPl ? 'Górny pasek gracza' : 'Persistent top bar',
    pollTitle: '/next & /board',
    pollSub: isPl ? 'odpytuje 5s → 15s → stop' : 'polls 5s → 15s → stop',
  };

  return (
    <figure
      className="my-4 rounded-[8px] border border-theme-border bg-theme-bg0 overflow-hidden select-none"
      aria-label={copy.caption}
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-theme-border bg-theme-bg2/60 text-[11px] font-mono text-[var(--text-dim)]">
        <span className="font-semibold text-[var(--text)]">{copy.caption}</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-theme-accent" aria-hidden="true" />
            <span>{copy.writeBadge}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#34d399]" aria-hidden="true" />
            <span>{copy.readBadge}</span>
          </span>
        </div>
      </div>

      {/* Desktop / Tablet Horizontal Architecture Graph (>= 640px) */}
      <div className="hidden sm:block p-3 sm:p-4">
        <svg
          viewBox="0 0 700 212"
          className="w-full h-auto block"
          role="img"
          aria-label={`${copy.triggerTitle} -> ${copy.claimTitle} -> ${copy.d1Title}; ${copy.hudTitle} -> ${copy.pollTitle} <- ${copy.d1Title}`}
        >
          <defs>
            <marker
              id="fh-arrow-sky"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--accent)" />
            </marker>
            <marker
              id="fh-arrow-emerald"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#34d399" />
            </marker>
          </defs>

          {/* Subtle lane rails */}
          <rect
            x="6"
            y="8"
            width="688"
            height="90"
            rx="8"
            fill="var(--bg-1)"
            fillOpacity="0.45"
            stroke="var(--border)"
            strokeOpacity="0.5"
            strokeDasharray="4 4"
          />
          <rect
            x="6"
            y="114"
            width="688"
            height="90"
            rx="8"
            fill="var(--bg-1)"
            fillOpacity="0.45"
            stroke="var(--border)"
            strokeOpacity="0.5"
            strokeDasharray="4 4"
          />

          {/* TOP ROW: Write Path */}
          {/* Node 1: MediaTracker Trigger */}
          <g transform="translate(18, 22)">
            <rect
              width="174"
              height="62"
              rx="7"
              fill="var(--bg-2)"
              stroke="var(--border)"
              strokeWidth="1.25"
            />
            <rect x="0" y="0" width="4" height="62" rx="2" fill="var(--accent)" />
            <text
              x="14"
              y="26"
              fill="var(--text)"
              fontSize="12.5"
              fontWeight="700"
              fontFamily="var(--font-sans, sans-serif)"
            >
              {copy.triggerTitle}
            </text>
            <text
              x="14"
              y="45"
              fill="var(--text-dim)"
              fontSize="11"
              fontFamily="var(--font-mono, monospace)"
            >
              {copy.triggerSub}
            </text>
          </g>

          {/* Edge: Trigger -> /ml/claim */}
          <line
            x1="194"
            y1="53"
            x2="234"
            y2="53"
            stroke="var(--accent)"
            strokeWidth="1.75"
            markerEnd="url(#fh-arrow-sky)"
          />

          {/* Node 2: /ml/claim */}
          <g transform="translate(238, 22)">
            <rect
              width="206"
              height="62"
              rx="7"
              fill="var(--bg-2)"
              stroke="var(--accent)"
              strokeOpacity="0.65"
              strokeWidth="1.25"
            />
            <text
              x="103"
              y="27"
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="13.5"
              fontWeight="700"
              fontFamily="var(--font-mono, monospace)"
            >
              {copy.claimTitle}
            </text>
            <text
              x="103"
              y="46"
              textAnchor="middle"
              fill="var(--text-dim)"
              fontSize="11.5"
              fontFamily="var(--font-mono, monospace)"
            >
              {copy.claimSub}
            </text>
          </g>

          {/* Edge: /ml/claim -> D1 */}
          <line
            x1="446"
            y1="53"
            x2="486"
            y2="53"
            stroke="var(--accent)"
            strokeWidth="1.75"
            markerEnd="url(#fh-arrow-sky)"
          />

          {/* Node 3: D1 */}
          <g transform="translate(490, 20)">
            <rect
              width="192"
              height="66"
              rx="7"
              fill="var(--bg-2)"
              stroke="var(--accent)"
              strokeWidth="1.5"
            />
            <text
              x="96"
              y="26"
              textAnchor="middle"
              fill="var(--text)"
              fontSize="13"
              fontWeight="700"
              fontFamily="var(--font-sans, sans-serif)"
            >
              {copy.d1Title}
            </text>
            <text
              x="96"
              y="46"
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="11"
              fontFamily="var(--font-mono, monospace)"
            >
              {copy.d1Sub}
            </text>
          </g>

          {/* Vertical + Horizontal Return Edge: D1 -> /next & /board */}
          <path
            d="M 586 88 L 586 159 L 448 159"
            fill="none"
            stroke="#34d399"
            strokeWidth="1.75"
            markerEnd="url(#fh-arrow-emerald)"
          />
          <text
            x="576"
            y="148"
            textAnchor="end"
            fill="#6ee7b7"
            fontSize="10.5"
            fontFamily="var(--font-mono, monospace)"
          >
            {isPl ? 'odczyt stanu' : 'state read'}
          </text>

          {/* BOTTOM ROW: Read / Polling Path */}
          {/* Node 4: Top HUD Panel */}
          <g transform="translate(18, 128)">
            <rect
              width="174"
              height="62"
              rx="7"
              fill="var(--bg-2)"
              stroke="var(--border)"
              strokeWidth="1.25"
            />
            <rect x="0" y="0" width="4" height="62" rx="2" fill="#34d399" />
            <text
              x="14"
              y="26"
              fill="var(--text)"
              fontSize="12"
              fontWeight="700"
              fontFamily="var(--font-sans, sans-serif)"
            >
              {isPl ? 'Panel HUD' : 'Top HUD Panel'}
            </text>
            <text
              x="14"
              y="45"
              fill="var(--text-dim)"
              fontSize="11"
              fontFamily="var(--font-mono, monospace)"
            >
              /flare.xml
            </text>
          </g>

          {/* Edge: Top HUD Panel -> polls /next & /board */}
          <line
            x1="194"
            y1="159"
            x2="234"
            y2="159"
            stroke="#34d399"
            strokeWidth="1.75"
            markerEnd="url(#fh-arrow-emerald)"
          />

          {/* Node 5: polls /next & /board */}
          <g transform="translate(238, 128)">
            <rect
              width="206"
              height="62"
              rx="7"
              fill="var(--bg-2)"
              stroke="#34d399"
              strokeOpacity="0.65"
              strokeWidth="1.25"
            />
            <text
              x="103"
              y="27"
              textAnchor="middle"
              fill="#6ee7b7"
              fontSize="13.5"
              fontWeight="700"
              fontFamily="var(--font-mono, monospace)"
            >
              {copy.pollTitle}
            </text>
            <text
              x="103"
              y="46"
              textAnchor="middle"
              fill="var(--text-dim)"
              fontSize="11.5"
              fontFamily="var(--font-mono, monospace)"
            >
              {copy.pollSub}
            </text>
          </g>
        </svg>
      </div>

      {/* Mobile Vertical Graph (< 640px) - keeps text crisp at ~1:1 CSS pixels */}
      <div className="sm:hidden p-3">
        <svg
          viewBox="0 0 336 374"
          className="w-full h-auto block"
          role="img"
          aria-label={`${copy.triggerTitle} -> ${copy.claimTitle} -> ${copy.d1Title}; ${copy.hudTitle} -> ${copy.pollTitle} <- ${copy.d1Title}`}
        >
          <defs>
            <marker
              id="fh-m-arrow-sky"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--accent)" />
            </marker>
            <marker
              id="fh-m-arrow-emerald"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#34d399" />
            </marker>
          </defs>

          {/* 1. MediaTracker Trigger */}
          <g transform="translate(18, 10)">
            <rect width="300" height="52" rx="7" fill="var(--bg-2)" stroke="var(--border)" strokeWidth="1.25" />
            <rect x="0" y="0" width="4" height="52" rx="2" fill="var(--accent)" />
            <text x="14" y="23" fill="var(--text)" fontSize="13" fontWeight="700" fontFamily="var(--font-sans, sans-serif)">
              {copy.triggerTitle}
            </text>
            <text x="14" y="40" fill="var(--text-dim)" fontSize="11.5" fontFamily="var(--font-mono, monospace)">
              {copy.triggerSub}
            </text>
          </g>

          <line x1="168" y1="64" x2="168" y2="84" stroke="var(--accent)" strokeWidth="1.75" markerEnd="url(#fh-m-arrow-sky)" />

          {/* 2. /ml/claim */}
          <g transform="translate(18, 88)">
            <rect width="300" height="52" rx="7" fill="var(--bg-2)" stroke="var(--accent)" strokeOpacity="0.65" strokeWidth="1.25" />
            <text x="150" y="23" textAnchor="middle" fill="#7dd3fc" fontSize="13" fontWeight="700" fontFamily="var(--font-mono, monospace)">
              {copy.claimTitle}
            </text>
            <text x="150" y="40" textAnchor="middle" fill="var(--text-dim)" fontSize="11.5" fontFamily="var(--font-mono, monospace)">
              {copy.claimSub}
            </text>
          </g>

          <line x1="168" y1="142" x2="168" y2="162" stroke="var(--accent)" strokeWidth="1.75" markerEnd="url(#fh-m-arrow-sky)" />

          {/* 3. Cloudflare D1 (Center Hub) */}
          <g transform="translate(18, 166)">
            <rect width="300" height="54" rx="7" fill="var(--bg-2)" stroke="var(--accent)" strokeWidth="1.5" />
            <text x="150" y="23" textAnchor="middle" fill="var(--text)" fontSize="13.5" fontWeight="700" fontFamily="var(--font-sans, sans-serif)">
              {copy.d1Title}
            </text>
            <text x="150" y="41" textAnchor="middle" fill="#7dd3fc" fontSize="11.5" fontFamily="var(--font-mono, monospace)">
              {copy.d1Sub}
            </text>
          </g>

          {/* D1 -> /next & /board */}
          <line x1="168" y1="222" x2="168" y2="242" stroke="#34d399" strokeWidth="1.75" markerEnd="url(#fh-m-arrow-emerald)" />

          {/* 4. polls /next & /board */}
          <g transform="translate(18, 246)">
            <rect width="300" height="52" rx="7" fill="var(--bg-2)" stroke="#34d399" strokeOpacity="0.65" strokeWidth="1.25" />
            <text x="150" y="23" textAnchor="middle" fill="#6ee7b7" fontSize="13" fontWeight="700" fontFamily="var(--font-mono, monospace)">
              {copy.pollTitle}
            </text>
            <text x="150" y="40" textAnchor="middle" fill="var(--text-dim)" fontSize="11.5" fontFamily="var(--font-mono, monospace)">
              {copy.pollSub}
            </text>
          </g>

          {/* HUD -> polls /next & /board (arrow points UP from HUD into /next & /board) */}
          <line x1="168" y1="316" x2="168" y2="300" stroke="#34d399" strokeWidth="1.75" markerEnd="url(#fh-m-arrow-emerald)" />

          {/* 5. Top HUD Panel */}
          <g transform="translate(18, 318)">
            <rect width="300" height="50" rx="7" fill="var(--bg-2)" stroke="var(--border)" strokeWidth="1.25" />
            <rect x="0" y="0" width="4" height="50" rx="2" fill="#34d399" />
            <text x="14" y="22" fill="var(--text)" fontSize="13" fontWeight="700" fontFamily="var(--font-sans, sans-serif)">
              {copy.hudTitle}
            </text>
            <text x="14" y="39" fill="var(--text-dim)" fontSize="11.5" fontFamily="var(--font-mono, monospace)">
              {copy.hudSub}
            </text>
          </g>
        </svg>
      </div>
    </figure>
  );
}
