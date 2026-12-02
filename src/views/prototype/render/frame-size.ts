import type { PreviewKind, PreviewViewport } from '../model';

export const VIEWPORT_WIDTH: Record<PreviewViewport, string> = {
  mobile: '390px',
  tablet: '834px',
  desktop: '1180px',
  fluid: '100%',
};

export const VIEWPORT_MIN_HEIGHT: Record<PreviewViewport, string> = {
  mobile: '620px',
  tablet: '640px',
  desktop: '520px',
  fluid: '420px',
};

export type FrameWindow =
  | { readonly kind: 'device'; readonly width: number; readonly height: number; readonly zoom: number }
  | { readonly kind: 'fill' };

/** What a frame draws around a device's screen, both sides together: a phone app's bezel. */
export const DEVICE_BEZEL: Record<PreviewKind, number> = { browser: 0, native: 22, mail: 0, sheet: 0, plain: 0 };

export const frameStyle = (kind: PreviewKind, viewport: PreviewViewport, frame: FrameWindow | null): string => {
  const base = `--frame-width:${VIEWPORT_WIDTH[viewport]};--frame-min-height:${VIEWPORT_MIN_HEIGHT[viewport]}`;
  if (frame?.kind !== 'device') return base;
  const bezel = DEVICE_BEZEL[kind];
  return `${base};--device-width:${frame.width + bezel}px;--device-height:${frame.height + bezel}px;zoom:${frame.zoom}`;
};
