import { Heading, Text } from '@fenix/ui';
import { type GuideBrowser, HOME_GUIDE, HOME_SCREEN_STEPS, type HomeScreenSystem } from './browsers';
import { FirefoxTip } from './FirefoxTip';
import { StepList } from './StepList';
import type { PagesT } from './words';

interface HomeStepsProps {
  browser: GuideBrowser;
  t: PagesT;
  /** The visitor's browser has no homepage setting: its steps are the ones that add the page to the home screen of this system. */
  homeScreen?: HomeScreenSystem | null;
}

/** One browser's steps for setting the homepage, and its notes. */
export function HomeSteps({ browser, t, homeScreen = null }: HomeStepsProps) {
  if (homeScreen) return <StepList steps={HOME_SCREEN_STEPS[homeScreen]} t={t} />;
  const guide = HOME_GUIDE[browser];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {guide.phone ? (
        <>
          <div className="flex flex-col gap-1">
            <Heading as="h3" size="label">
              {t('pages.home.computer')}
            </Heading>
            <StepList steps={guide.steps} t={t} />
          </div>
          <div className="flex flex-col gap-1">
            <Heading as="h3" size="label">
              {t('pages.home.phone')}
            </Heading>
            <StepList steps={guide.phone} t={t} />
          </div>
        </>
      ) : (
        <StepList steps={guide.steps} t={t} />
      )}
      {guide.note ? (
        <Text size="xs" tone="muted">
          {t(guide.note)}
        </Text>
      ) : null}
      {browser === 'firefox' ? <FirefoxTip t={t} /> : null}
    </div>
  );
}
