// shared/config/tiers.ts

export type UserTier = 'demo' | 'free' | 'premium' | 'desktop';

/**
 * Restoration methods.
 * Shaders match the Desktop Studio UI (page.tsx).
 * Neural slots use BasicVSR++ (temporal) and FBCNN (deblocking).
 */
export type RestorationModel =
  | 'none'
  | 'robidouxsharp'
  | 'robidoux'
  | 'fsr'
  | 'basicvsr++'
  | 'fbcnn';

export interface TierOffering {
  label: string;
  codecs: Array<'vp9' | 'av1'>;
  models: RestorationModel[];
  defaultModel: RestorationModel | null;
  vp9OnSlowOrWeak: boolean;
  maxWidth: number;
  expiryHours: number;
  stageExpiryHours: number;
  maxFileSizeMB: number;
  canUseVMAF: boolean;
  enforceSizeGate: true;
}

// Matches Desktop Studio UI Engine IDs
const SHADERS: RestorationModel[] = ['robidouxsharp', 'robidoux', 'fsr'];

export const PROGRESSIVE_OFFERINGS: Record<UserTier, TierOffering> = {
  demo: {
    label: 'Demo',
    codecs: ['vp9'],
    models: [],
    defaultModel: null,
    vp9OnSlowOrWeak: true,
    maxWidth: 960,
    expiryHours: 24,
    stageExpiryHours: 9,
    maxFileSizeMB: 100,
    canUseVMAF: false,
    enforceSizeGate: true,
  },
  free: {
    label: 'Free',
    codecs: ['av1', 'vp9'],
    models: [...SHADERS],
    defaultModel: 'fsr',
    vp9OnSlowOrWeak: true,
    maxWidth: 1280,
    expiryHours: 72,
    stageExpiryHours: 9,
    maxFileSizeMB: 500,
    canUseVMAF: false,
    enforceSizeGate: true,
  },
  premium: {
    label: 'Premium',
    codecs: ['av1', 'vp9'],
    models: [...SHADERS, 'fbcnn', 'basicvsr++'],
    defaultModel: 'fsr',
    vp9OnSlowOrWeak: true,
    maxWidth: 1920,
    expiryHours: 168,
    stageExpiryHours: 9,
    maxFileSizeMB: 2000,
    canUseVMAF: true,
    enforceSizeGate: true,
  },
  desktop: {
    label: 'Desktop',
    codecs: ['av1', 'vp9'],
    models: [...SHADERS, 'fbcnn', 'basicvsr++'],
    defaultModel: 'fsr',
    vp9OnSlowOrWeak: true,
    maxWidth: 3840,
    expiryHours: 0,
    stageExpiryHours: 9,
    maxFileSizeMB: 8000,
    canUseVMAF: true,
    enforceSizeGate: true,
  },
};

export function codecForTier(
  tier: UserTier,
  opts: { forceVp9?: boolean; slowOrWeak?: boolean }
): 'vp9' | 'av1' {
  const o = PROGRESSIVE_OFFERINGS[tier];
  if (!o.codecs.includes('av1')) return 'vp9';
  if (opts.forceVp9 || (o.vp9OnSlowOrWeak && opts.slowOrWeak)) return 'vp9';
  return 'av1';
}

export function modelAllowed(
  tier: UserTier,
  model: string | null | undefined
): boolean {
  if (!model || model === 'none') return true;
  // Shaders are allowed for any non-demo tier
  if (model === 'robidouxsharp' || model === 'robidoux' || model === 'fsr') {
    return tier !== 'demo';
  }
  return PROGRESSIVE_OFFERINGS[tier].models.includes(model as RestorationModel);
}

export function canAccessModel(tier: UserTier, model: string | null | undefined): boolean {
  return modelAllowed(tier, model);
}

export function getDefaultModel(tier: UserTier): RestorationModel | null {
  return PROGRESSIVE_OFFERINGS[tier]?.defaultModel ?? null;
}

export function hasDesktopAccess(tier: UserTier): boolean {
  return tier === 'premium' || tier === 'desktop';
}