export const isApplePlatform = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const hinted = (navigator as Navigator & { readonly userAgentData?: { readonly platform?: string } }).userAgentData
    ?.platform;
  return /mac|iphone|ipad|ipod/i.test(hinted ?? navigator.platform);
};
