export const categories = {
  dance: 'Dans',
  instrument: 'Enstrüman',
  vocal: 'Karaoke/Vokal'
};

export interface Entry {
  id: string;
  name: string;
  category: keyof typeof categories;
  type: 'group' | 'individual';
  members: {name: string; class: string}[];
}

export interface Demo {
  entries: Entry[];
  current: Entry;
  criteria: string[];
  juryCount: number;
  canManage: boolean;
  mode: 'local' | 'preview' | 'cloud';
  setup?: string[];
}

export function details(entry: Omit<Entry, 'id'>) {
  const type = entry.type === 'group' ? 'Grup' : 'Bireysel · ' + entry.members[0].class;
  return type + ' · ' + categories[entry.category];
}
