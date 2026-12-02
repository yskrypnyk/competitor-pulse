import type { ReactElement } from 'react';

import { formatTime } from '../utils/formatTime';

export function TimeText({ value }: { readonly value: string }): ReactElement {
  return <time dateTime={value}>{formatTime(value)}</time>;
}
