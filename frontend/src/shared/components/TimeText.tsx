import type { ReactElement } from 'react';

import { formatTime } from '../utils/formatTime';

/** An API time as a `<time>` element. */
export function TimeText({ value }: { readonly value: string }): ReactElement {
  return <time dateTime={value}>{formatTime(value)}</time>;
}
