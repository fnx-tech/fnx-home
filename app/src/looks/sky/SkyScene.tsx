import { cn } from '@fenix/ui';
import { type ComponentType, lazy, Suspense, useEffect, useId, useRef } from 'react';
import type { SceneProps } from './scenes/sceneProps';
import { oklchOf } from './skyColours';
import type { SkyId } from './skyIds';
import type { SkyState } from './skyState';

/** A sky's drawing loads when that sky is chosen (FT-N2), so the opening bundle holds none of them. */
const AstrolabeScene = lazy(() => import('./scenes/AstrolabeScene').then((m) => ({ default: m.AstrolabeScene })));
const AuroraScene = lazy(() => import('./scenes/AuroraScene').then((m) => ({ default: m.AuroraScene })));
const BauhausScene = lazy(() => import('./scenes/BauhausScene').then((m) => ({ default: m.BauhausScene })));
const CityScene = lazy(() => import('./scenes/CityScene').then((m) => ({ default: m.CityScene })));
const DunesScene = lazy(() => import('./scenes/DunesScene').then((m) => ({ default: m.DunesScene })));
const GardenScene = lazy(() => import('./scenes/GardenScene').then((m) => ({ default: m.GardenScene })));
const TigrisScene = lazy(() => import('./scenes/TigrisScene').then((m) => ({ default: m.TigrisScene })));
const UkiyoScene = lazy(() => import('./scenes/UkiyoScene').then((m) => ({ default: m.UkiyoScene })));

/** Each sky's drawing and where its gradient puts the middle and bottom colours (K2: kinds through a table). */
const SCENES: Record<SkyId, { Scene: ComponentType<SceneProps>; stops: readonly [number, number] }> = {
  garden: { Scene: GardenScene, stops: [0.55, 1] },
  astrolabe: { Scene: AstrolabeScene, stops: [0.6, 1] },
  tigris: { Scene: TigrisScene, stops: [0.62, 0.82] },
  bauhaus: { Scene: BauhausScene, stops: [0.7, 0.85] },
  ukiyo: { Scene: UkiyoScene, stops: [0.6, 0.85] },
  dunes: { Scene: DunesScene, stops: [0.6, 0.78] },
  city: { Scene: CityScene, stops: [0.6, 0.88] },
  aurora: { Scene: AuroraScene, stops: [0.55, 0.9] },
};

interface SkySceneProps {
  sky: SkyId;
  state: SkyState;
  /** False holds every drawing still: no animation is rendered at all. */
  isAnimated: boolean;
  /** Freezes running animations where they are (the tab is hidden). */
  isPaused?: boolean;
  className?: string;
}

/** One sky drawn as an SVG that covers its box, anchored at the bottom so the land always shows. */
export function SkyScene({ sky, state, isAnimated, isPaused = false, className }: SkySceneProps) {
  const ref = useRef<SVGSVGElement>(null);
  const prefix = `sky${useId().replace(/\W/g, '')}`;
  const idOf = (name: string) => `${prefix}-${name}`;
  const { Scene, stops } = SCENES[sky];
  const [top, middle, bottom] = state.colours;

  useEffect(() => {
    const svg = ref.current;
    // jsdom and some older engines have no SVG animation clock.
    if (!svg || typeof svg.pauseAnimations !== 'function') return;
    if (isPaused) svg.pauseAnimations();
    else svg.unpauseAnimations();
  }, [isPaused]);

  return (
    <svg
      ref={ref}
      viewBox="0 0 1600 1000"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      data-sky={sky}
      data-sky-motion={isAnimated ? 'moving' : 'still'}
      className={cn('block size-full', className)}
    >
      <defs>
        <linearGradient id={idOf('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={oklchOf(top)} />
          <stop offset={stops[0]} stopColor={oklchOf(middle)} />
          <stop offset={stops[1]} stopColor={oklchOf(bottom)} />
        </linearGradient>
      </defs>
      <rect width="1600" height="1000" fill={`url(#${idOf('sky')})`} />
      <Suspense fallback={null}>
        <Scene state={state} idOf={idOf} isAnimated={isAnimated} />
      </Suspense>
    </svg>
  );
}
