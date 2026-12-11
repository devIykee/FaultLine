import { actionJson, actionOptions } from '@/server/actions';

export const dynamic = 'force-static';

/** Maps burst pages to their Action (B10 "Blinks for bursts"). */
export function GET() {
  return actionJson({
    rules: [
      { pathPattern: '/burst/*', apiPath: '/api/actions/burst/*' },
      { pathPattern: '/seismograph/*', apiPath: '/api/actions/burst/*' },
    ],
  });
}

export const OPTIONS = actionOptions;
