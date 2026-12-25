import { INK, oklchOf } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import type { ArcPoint, SceneProps } from './sceneProps';

const STARS: readonly (readonly [number, number, number])[] = [
  [120, 90, 2],
  [260, 200, 1.6],
  [420, 70, 2.2],
  [600, 160, 1.5],
  [760, 60, 2],
  [900, 220, 1.4],
  [1040, 110, 2.3],
  [1200, 60, 1.7],
  [1350, 180, 2],
  [1500, 90, 1.6],
  [340, 330, 1.4],
  [700, 300, 1.8],
  [1120, 300, 1.5],
  [1460, 320, 1.3],
  [60, 280, 1.5],
];

const arc = (progress: number, height: number): ArcPoint => [140 + progress * 1320, 700 - height * 560];

/** The garden: paper-cut hills, date palms and a lote tree, with birds on its branch by day and an owl at night. */
export function GardenScene({ state, idOf, isAnimated }: SceneProps) {
  const { isDay, phase, progress, height } = state;
  const [x, y] = arc(progress, height);
  const paper = `url(#${idOf('paper')})`;
  const shade = phase === 'night' ? 1 : phase === 'day' ? 0 : Math.max(0, 0.55 - (isDay ? height : 0));
  const starOpacity = phase === 'night' ? 1 : phase === 'day' ? 0 : 0.35;
  return (
    <g>
      <defs>
        <filter id={idOf('paper')} x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor={oklchOf(INK.paperShadow)} floodOpacity="0.28" />
        </filter>
      </defs>
      {starOpacity > 0 && (
        <g data-sky-part="stars" opacity={starOpacity} fill={oklchOf(INK.star)}>
          {STARS.map(([cx, cy, r]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
          ))}
        </g>
      )}
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x} ${y})`} filter={paper}>
          <circle r="88" fill={oklchOf(INK.sunHalo, 0.45)} />
          <circle r="66" fill={oklchOf(INK.sunBody)} />
          <circle r="46" fill={oklchOf(INK.sunCore)} />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x} ${y})`} filter={paper}>
          <circle r="70" fill={oklchOf(INK.moonHalo, 0.25)} />
          <path d="M18 -50a52 52 0 1 0 32 92 44 44 0 1 1 -32 -92z" fill={oklchOf(INK.moonBody)} />
        </g>
      )}
      <g filter={paper} opacity="0.95" fill={oklchOf(INK.cloud)}>
        {isAnimated && <SkyDrift by="160 0" seconds={90} isSwing />}
        <path d="M120 260c0-30 30-48 58-36 10-30 60-36 76-6 30-6 50 14 46 42z" />
      </g>
      <g filter={paper} opacity="0.9" fill={oklchOf(INK.cloud)}>
        {isAnimated && <SkyDrift by="-120 0" seconds={120} isSwing />}
        <path d="M520 180c0-26 26-40 50-30 9-26 52-30 66-5 26-5 43 12 40 35z" />
      </g>
      {(phase === 'day' || phase === 'dawn') && (
        <g data-sky-part="birds" fill={oklchOf(INK.flock)}>
          {isAnimated && <SkyDrift by="1400 -60" seconds={45} />}
          <path d="M200 300q12-10 22 0q10-10 22 0q-11-5-22 2q-11-7-22-2z" />
          <path d="M250 270q9-8 17 0q8-8 17 0q-9-4-17 2q-8-6-17-2z" />
          <path d="M160 260q8-7 15 0q7-7 15 0q-8-4-15 1q-7-5-15-1z" />
        </g>
      )}
      <g>
        <path d="M0 640C180 560 340 600 520 560S880 520 1040 580 1400 540 1600 590V1000H0z" fill={oklchOf(INK.hills)} filter={paper} />
        <path d="M0 720C160 680 300 700 460 670S760 650 940 700 1300 660 1600 700V1000H0z" fill={oklchOf(INK.meadow)} filter={paper} />
        <g fill={oklchOf(INK.palm)} filter={paper}>
          <path d="M300 690l6-120 6 120z" />
          <path d="M306 572c-40-6-64 16-74 30 22-14 48-20 74-18 26-2 52 4 74 18-10-14-34-36-74-30z" />
          <path d="M306 572c-20-24-46-24-60-20 22 2 42 10 60 20 18-10 38-18 60-20-14-4-40-4-60 20z" />
          <path d="M1000 704l5-96 5 96z" />
          <path d="M1005 610c-34-5-54 13-62 25 18-12 40-17 62-15 22-2 44 3 62 15-8-12-28-30-62-25z" />
          <path d="M1005 610c-17-20-39-20-50-17 18 2 35 8 50 17 15-9 32-15 50-17-11-3-33-3-50 17z" />
        </g>
        <path d="M0 800C200 770 380 790 560 770S900 750 1100 790 1400 770 1600 785V1000H0z" fill={oklchOf(INK.sand)} filter={paper} />
        <path d="M0 880C240 860 520 880 760 864S1240 850 1600 870V1000H0z" fill={oklchOf(INK.sandNear)} filter={paper} />
      </g>
      <g filter={paper}>
        <path d="M1310 1000c6-90 2-170-14-230l26-4c14 70 18 150 18 234z" fill={oklchOf(INK.bark)} />
        <path d="M1316 800c-60-30-120-30-170-10l6 14c50-14 104-12 156 10z" fill={oklchOf(INK.bark)} />
        <path d="M1330 790c40-40 100-56 160-48l-2 14c-56-6-108 8-150 44z" fill={oklchOf(INK.bark)} />
        <g>
          {isAnimated && <SkyDrift by="6 0" seconds={7} isSwing />}
          <ellipse cx="1180" cy="760" rx="120" ry="70" fill={oklchOf(INK.leafDark)} />
          <ellipse cx="1470" cy="720" rx="140" ry="82" fill={oklchOf(INK.leafDark)} />
          <ellipse cx="1320" cy="660" rx="190" ry="110" fill={oklchOf(INK.leafMid)} />
          <ellipse cx="1250" cy="610" rx="110" ry="66" fill={oklchOf(INK.leafLight)} />
          <ellipse cx="1420" cy="600" rx="100" ry="60" fill={oklchOf(INK.leafLight)} />
        </g>
      </g>
      {isDay && (
        <g data-sky-part="birds">
          <g transform="translate(1196 790)" fill={oklchOf(INK.robin)}>
            <ellipse rx="16" ry="12" />
            <circle cx="12" cy="-10" r="8" />
            <path d="M19 -11l9 2-9 3z" fill={oklchOf(INK.beak)} />
            <circle cx="14" cy="-12" r="1.6" fill={oklchOf(INK.eyeDot)} />
            <path d="M-14 0l-14 6 12 2z" />
          </g>
          <g transform="translate(1250 784) scale(-1 1)" fill={oklchOf(INK.bluebird)}>
            <ellipse rx="14" ry="11" />
            <circle cx="11" cy="-9" r="7" />
            <path d="M17 -10l8 2-8 3z" fill={oklchOf(INK.beak)} />
            <circle cx="13" cy="-11" r="1.5" fill={oklchOf(INK.eyeDot)} />
          </g>
        </g>
      )}
      {phase === 'night' && (
        <g data-sky-part="owl" transform="translate(1458 742)">
          <ellipse rx="26" ry="32" fill={oklchOf(INK.owl)} />
          <ellipse cy="8" rx="16" ry="20" fill={oklchOf(INK.owlBelly)} />
          <path d="M-22 -26l8 12h-12zM22 -26l-8 12h12z" fill={oklchOf(INK.owl)} />
          <circle cx="-10" cy="-12" r="9" fill={oklchOf(INK.owlEye)} />
          <circle cx="10" cy="-12" r="9" fill={oklchOf(INK.owlEye)} />
          <circle cx="-10" cy="-12" r="4" fill={oklchOf(INK.owlPupil)} />
          <circle cx="10" cy="-12" r="4" fill={oklchOf(INK.owlPupil)} />
          <path d="M-4 -4l4 6 4-6z" fill={oklchOf(INK.owlBeak)} />
        </g>
      )}
      {shade > 0 && (
        <rect width="1600" height="1000" fill={oklchOf(INK.nightShade)} opacity={shade * 0.75} style={{ mixBlendMode: 'multiply' }} />
      )}
    </g>
  );
}
