export function samples() {
  const rows = [];
  const now = Date.now();
  const date = (days) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const fixtures = [
    [
      'Northline Goods',
      'proposal',
      'Revisit the scope with finance',
      -2,
      'Andrew',
      5800,
      'Growth plan',
      'Agency transition',
    ],
    [
      'Cedar & Bay',
      'won',
      'Approve the launch assortment',
      4,
      'Morgan',
      7500,
      'Walmart guide',
      'Walmart expansion',
    ],
    [
      'Vale Nutrition',
      'booked',
      'Prepare a SKU margin review',
      0,
      'Andrew',
      0,
      'Calendly',
      'Improve ad profit',
    ],
    ['Linden Home', 'new', '', -1, '', 0, 'AI audit', 'Amazon listing review'],
    ['Scout Supply', 'won', 'Review ad pacing', 1, 'Jamie', 5400, 'Growth plan', 'Improve ad profit'],
    [
      'Saltwater Labs',
      'contacted',
      'Confirm stock coverage',
      1,
      'Morgan',
      0,
      'AI audit',
      'Walmart expansion',
    ],
    [
      'Park Avenue Pet',
      'won',
      'Confirm access to Seller Central',
      0,
      'Jamie',
      6300,
      'Account review',
      'Agency transition',
    ],
    ['Outpost Kitchen', 'new', '', -2, '', 0, 'Account review', 'Improve ad profit'],
    [
      'Juniper & Ash',
      'proposal',
      'Agree on handoff timing',
      5,
      'Andrew',
      6500,
      'Growth plan',
      'Agency transition',
    ],
    ['Acorn Kids', 'won', 'Check branded spend', 6, 'Morgan', 5100, 'AI audit', 'Improve ad profit'],
    ['Bloom Workshop', 'lost', '', 2, 'Jamie', 0, 'Calendly', 'Listing review'],
    ['Springform', 'new', '', 0, '', 0, 'Growth plan', 'Walmart expansion'],
  ];
  for (const [i, [company, stage, nextAction, days, owner, amount, source, priority]] of fixtures.entries()) {
    const email = 'contact' + (i + 1) + '@example.com';
    const active = stage === 'won';
    const created = now - (stage === 'new' ? -days * 24 + 3 : active ? 1200 + i : 280 + i) * 3600000;
    const row = {
      company,
      email,
      created,
      updated: created,
      version: 1,
      stage,
      nextAction,
      owner,
      priority,
      source,
      marketplace: priority.includes('Walmart') ? 'Walmart' : 'Amazon',
      adspend: '$10K – $50K',
      followUp: nextAction ? date(days) : '',
      proposal: stage === 'proposal' ? amount : 0,
      mrr: active ? amount : 0,
      history: [{ stage: 'new', at: created, mrr: 0 }],
      reviewHistory: [],
      onboarding: [],
    };
    if (stage !== 'new') row.history.push({ stage, at: created + 86400000, mrr: row.mrr });
    if (active)
      Object.assign(row, {
        reviewDate: date(i === 1 ? 0 : i === 4 ? 4 : 20),
        renewalDate: date(i === 4 ? 17 : 86),
        onboarding: i === 6 ? ['kickoff'] : ['kickoff', 'access', 'baseline', 'plan'],
      });
    rows.push(row);
  }
  return rows;
}
