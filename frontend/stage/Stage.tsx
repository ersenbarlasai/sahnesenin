import type { Demo } from '../model';
import { EntryScreen } from './StageContest';

// Ekran provası: aynı düzen, örnek jüri adlarıyla.
export function Stage({data}: {data: Demo}) {
  return <EntryScreen entry={data.current}
    judges={Array.from({length: data.juryCount}, (_, i) => ({ name: 'Jüri ' + (i + 1) }))} />;
}
