import { formatInt } from '@faultline/core/format';
import type { Vital } from '@/components/Header';
import type { Vitals } from '@/server/queries';

export const homeVitals = (v: Vitals): Vital[] => [
  { label: 'Launches today', value: formatInt(v.launchesToday) },
  { label: 'Launch rate', value: formatInt(v.perMinute), unit: 'per min' },
  { label: 'Bursts, last hour', value: formatInt(v.burstsHour) },
  { label: 'Rifts open', value: formatInt(v.riftsOpen) },
];
