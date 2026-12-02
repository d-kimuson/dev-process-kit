import { css, html, nothing, svg, type TemplateResult } from 'lit';
import {
  Circle,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CirclePlay,
  CircleX,
  Clock,
  Eye,
  Flag,
  Lightbulb,
} from 'lucide';

import type { StatusIcon, StatusTone } from '../model';
import type { StatusSegment } from '../status-view';

import { lucide } from '../../../core/render/icons';

/** A status's palette token as an inline custom property; `gray`, and `undefined`, is the neutral ink. */
export const statusToneStyle = (tone: StatusTone | null | undefined): string =>
  `--usm-tone: var(--dpk-${tone === undefined || tone === null || tone === 'gray' ? 'ink-faint' : tone})`;

export type IconSource = { readonly icon: StatusIcon; readonly progress: number | undefined };

const GLYPHS: Record<Exclude<StatusIcon, 'progress'>, () => TemplateResult> = {
  circle: lucide(Circle),
  lightbulb: lucide(Lightbulb),
  flag: lucide(Flag),
  play: lucide(CirclePlay),
  clock: lucide(Clock),
  eye: lucide(Eye),
  pause: lucide(CirclePause),
  check: lucide(CircleCheck),
  x: lucide(CircleX),
};

const noStatus = lucide(CircleDashed);

/** Lucide has no such icon, so the ring is drawn on Lucide's grid and stroke. */
const progressGlyph = (progress: number): TemplateResult => {
  if (progress >= 1) return GLYPHS.check();
  const circumference = 2 * Math.PI * 4.5;
  return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="12" cy="12" r="10"></circle>
    ${
      progress > 0
        ? svg`<circle
            class="si-pie"
            cx="12"
            cy="12"
            r="4.5"
            stroke-dasharray=${`${progress * circumference} ${circumference}`}
            transform="rotate(-90 12 12)"
          ></circle>`
        : nothing
    }
  </svg>`;
};

export const statusIcon = (source: IconSource | undefined): TemplateResult => {
  const glyph =
    source === undefined
      ? noStatus()
      : source.icon === 'progress'
        ? progressGlyph(source.progress ?? 1)
        : GLYPHS[source.icon]();
  return html`<span class="status-icon">${glyph}</span>`;
};

export const statusBar = (segments: readonly StatusSegment[], label: string): TemplateResult | typeof nothing => {
  if (segments.length === 0) return nothing;
  return html`<span class="status-bar" role="img" aria-label=${label}>
    ${segments.map(
      (segment) =>
        html`<span
          class="status-bar-part"
          data-status=${segment.id}
          title=${`${segment.name}: ${segment.count}`}
          style=${`${statusToneStyle(segment.tone)};flex-grow:${segment.count}`}
        ></span>`,
    )}
  </span>`;
};

export const statusStyles = css`
  .status-icon {
    display: block;
    flex: none;
    width: 16px;
    height: 16px;
    color: var(--usm-tone);
  }
  .status-icon svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .status-icon .si-pie {
    stroke-width: 9;
  }
  .status-bar {
    display: flex;
    gap: 2px;
    height: 6px;
    min-width: 0;
  }
  .status-bar-part {
    min-width: 4px;
    border-radius: 3px;
    background: var(--usm-tone);
  }
  .status-bar-part[data-status=''] {
    background: color-mix(in srgb, var(--dpk-ink-faint) 30%, transparent);
  }
`;
