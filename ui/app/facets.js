// Filter groups for the Pages and sot_pages tabs. A filter matches an item when
// the item has one of the chosen values of each group (OR in a group, AND
// between groups).

export const PAYMENT_LABELS = {
  'credit-card': 'Card',
  paypal: 'PayPal',
  'google-pay': 'Google Pay',
  'apple-pay': 'Apple Pay',
  venmo: 'Venmo',
  freemium: 'Freemium',
};

export const SELECTOR_LABELS = { component: 'Component', loose: 'Loose', none: 'None' };

export const paymentLabel = method => PAYMENT_LABELS[method] || method;

export function pageTypeOf(item) {
  if (item.pageType) return item.pageType;
  const source = item.meta?.source?.split('/') || [];
  return source.length === 5 ? source[3] : '–';
}

const yesNo = value => [value ? 'Yes' : 'No'];

export const GROUPS = [
  { key: 'kind', title: 'Kind', scopes: ['pages'], values: item => [item.kind === 'page' ? 'Page' : 'Sot copy'] },
  {
    key: 'build',
    title: 'Build',
    scopes: ['pages'],
    values: item => [item.dev ? 'Dev running' : null, !item.lastBuild ? 'Never built' : item.lastBuild.ok ? 'Passed' : 'Failed'].filter(Boolean),
  },
  { key: 'brand', title: 'Brand', values: item => [item.brand] },
  { key: 'pageType', title: 'Page type', values: item => [pageTypeOf(item)] },
  { key: 'downsell', title: 'Downsell', values: item => yesNo(item.facts.downsell?.present) },
  { key: 'triggers', title: 'Exit triggers', values: item => item.facts.downsell?.triggers || [] },
  { key: 'fcra', title: 'FCRA modal', values: item => yesNo(item.facts.fcra) },
  { key: 'spm', title: 'SPM', values: item => yesNo(item.facts.spm) },
  {
    key: 'payment',
    title: 'Payment methods',
    values: item => (item.facts.paymentMethods?.length ? item.facts.paymentMethods.map(paymentLabel) : ['None']),
  },
  {
    key: 'selectors',
    title: 'Payment selectors',
    values: item => [SELECTOR_LABELS[item.facts.paymentSelectors] || 'None'],
  },
  { key: 'spwc', title: 'SPWC source', values: item => [item.facts.spwc?.source || 'none'] },
  { key: 'variant', title: 'Entry file', values: item => [item.facts.variant || '–'] },
  { key: 'tags', title: 'Tags', scopes: ['pages'], values: item => item.meta?.tags || [] },
];

export const groupsFor = scope => GROUPS.filter(group => !group.scopes || group.scopes.includes(scope));

function matchesSearch(item, search) {
  if (!search) return true;
  const haystack = [item.id, item.name, item.brand, pageTypeOf(item), ...(item.meta?.tags || [])].join(' ').toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every(word => haystack.includes(word));
}

export function applyFilters(items, scope, filters, search, exceptKey = null) {
  const active = groupsFor(scope).filter(group => group.key !== exceptKey && filters[group.key]?.length);
  return items.filter(
    item => matchesSearch(item, search) && active.every(group => group.values(item).some(value => filters[group.key].includes(value))),
  );
}

// Counts for each value of each group, against the items that the other groups allow
export function facetCounts(items, scope, filters, search) {
  return groupsFor(scope).map(group => {
    const pool = applyFilters(items, scope, filters, search, group.key);
    const all = new Map();
    for (const item of items) for (const value of group.values(item)) all.set(value, 0);
    for (const item of pool) for (const value of group.values(item)) all.set(value, (all.get(value) || 0) + 1);
    const order = ['Yes', 'No'];
    const values = [...all.entries()].sort((a, b) => {
      if (order.includes(a[0]) && order.includes(b[0])) return order.indexOf(a[0]) - order.indexOf(b[0]);
      return b[1] - a[1] || String(a[0]).localeCompare(String(b[0]));
    });
    return { ...group, values };
  });
}
