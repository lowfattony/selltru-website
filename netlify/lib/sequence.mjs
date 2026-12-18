// Only fixed copy reaches the email provider. No visitor data goes into URLs or markup.
export const tracks = {
  profit: [
    [
      'Which campaign deserves the next $500?',
      'Pull 30 days of search terms. Separate your brand name from generic queries. For each group, subtract product costs, fees, returns and ad spend from sales. Which group still makes money when you remove the branded orders?',
      'Compare ad spend with total sales',
      '/amazon-tacos-calculator',
    ],
    [
      'What changed when ACoS went from 49% to 43%?',
      'On one Amazon account, our team separated match types and moved converting searches into manual campaigns. We cut terms that spent without orders. Sales rose 18% over the month. Look at the search terms you would protect before cutting an entire campaign.',
      'See the account changes',
      '/case-studies#acos-reduction',
    ],
    [
      'A stop rule for your next budget test',
      'Before shifting spend, write down the minimum contribution you need after ads. Move a small amount between comparable products and hold total spend steady. If attributed revenue rises but total contribution falls, reverse the change.',
      'Plan a budget review with our team',
      '/growth-plan?priority=profit',
    ],
  ],
  walmart: [
    [
      'Which three products belong on Walmart first?',
      'Pick three items with reliable replenishment. Compare the delivered price shoppers see with the price you need after fees, shipping and returns. Remove anything that only works with a permanent discount.',
      'Check your launch economics',
      '/walmart-connect-calculator',
    ],
    [
      'What happened before one brand reached $150K a month?',
      'We rebuilt item pages around how Walmart customers searched and moved inventory into Walmart Fulfillment Services. Before increasing your own spend, check whether a shopper can find the right variant and see a competitive delivery date.',
      'Read the Walmart case study',
      '/case-studies#walmart-scale',
    ],
    [
      'Set a reorder rule before funding more ads',
      'Divide sellable units by average daily sales. Compare that number with the days until new units are available. If the gap is tight, move the next ad test to an item with more stock.',
      'Map out your Walmart pilot',
      '/growth-plan?priority=walmart',
    ],
  ],
  transition: [
    [
      'Three things to secure before switching agencies',
      'Confirm your company controls administrator access, billing and recovery contacts. Record who owns each open support case. Keep a dated copy of current campaign settings so the next team has a baseline.',
      'Review the handoff plan',
      '/growth-plan?priority=transition',
    ],
    [
      'Who can change your bids on Monday?',
      'List each rule, platform and person able to change bids. Give each campaign one owner and a specific handoff date. Two tools adjusting the same bids can quietly undo an otherwise careful transition.',
      'Compare agency responsibilities',
      '/full-service-marketplace-management',
    ],
    [
      'A fair first-month agency review',
      'Ask the incoming team to explain one change it kept, one it reversed and one it postponed. Compare margin, stock and sales to the same period before the handoff, with promotions marked separately.',
      'Compare what agency fees cover',
      '/marketplace-agency-pricing',
    ],
  ],
  listing: [
    [
      'One useful test after your listing audit',
      'Read the last ten shopper questions. Pick the most frequent uncertainty and find the first image that answers it. If shoppers need to scroll through every image, move the answer up and track conversion.',
      'See a listing review example',
      '/amazon-listing-optimization-services',
    ],
    [
      'Before you pay for more traffic',
      'Compare two weeks of sessions and unit sales. If traffic stayed flat and orders fell, check price, delivery and offer ownership before changing bids. A lost offer can look like a marketing problem.',
      'Explore a conversion example',
      '/#ai',
    ],
    [
      'Which listing should your team fix next?',
      'Rank products by visits, then flag the ones converting below their own normal rate. Start with an in-stock item where a recovered order leaves enough profit to make the change worthwhile.',
      'Bring your shortlist to a review',
      '/free-audit',
    ],
  ],
};
export function trackFor(d) {
  if (d.priority === 'Improve ad profit') return 'profit';
  if (d.priority === 'Switch agencies') return 'transition';
  if (d.priority === 'Expand to Walmart' || /walmart/i.test(d.marketplace || '')) return 'walmart';
  return ['Homepage AI listing audit', 'Homepage team listing review'].includes(d.source) ? 'listing' : 'profit';
}
export function message(track, step, id, sign) {
  const base = 'https://selltru.com';
  const action = (kind) =>
    base + '/.netlify/functions/lifecycle?' + kind + '=' + id + '.' + sign(kind + ':' + id);
  const stop = action('stop');
  const [subject, copy, label, path] =
    step === 0
      ? [
          'Confirm your SellTru field notes',
          'Someone requested three practical marketplace emails from SellTru over the next ten days. Confirm below to receive them. If you did not request this, ignore this email.',
          'Confirm my three emails',
          action('confirm'),
        ]
      : tracks[track][step - 1];
  const target = new URL(path, base);
  if (step)
    for (const [k, v] of Object.entries({
      utm_source: 'selltru',
      utm_medium: 'email',
      utm_campaign: track,
      utm_content: 'note_' + step,
    }))
      target.searchParams.set(k, v);
  const cta = target.href;
  const footer = 'SellTru · 333 Las Olas Way, Fort Lauderdale, FL 33301';
  const reply = step ? 'What decision is your team weighing? Reply to this email and tell us.' : '';
  const brand = step ? 'FIELD NOTES &nbsp; / &nbsp; 0' + step + ' OF 03' : 'EMAIL PREFERENCES';
  const text = [subject, copy, label + ' — ' + cta, reply, footer, 'Unsubscribe — ' + stop]
    .filter(Boolean)
    .join('\n\n');
  const html = `<div style="background:#eff6ff;padding:24px 10px;font:16px/1.65 Arial;color:#122b50"><div style="margin:auto;max-width:530px;background:white;padding:30px;border-radius:18px"><b style="font-size:25px;color:#064bd9">SellTru</b><p style="font-size:12px;letter-spacing:1px;color:#386099">${brand}</p><h1 style="font-size:29px;line-height:1.15;color:#081d42">${subject}</h1><p>${copy}</p><p style="margin:24px 0"><a style="display:inline-block;padding:12px 18px;border-radius:25px;color:white;background:#064bd9;text-decoration:none" href="${cta.replaceAll('&', '&amp;')}">${label} →</a></p><p>${reply}</p><p style="font-size:13px;color:#475d79">${footer}<br><a href="${stop}">Unsubscribe</a></p></div></div>`;
  return {
    subject,
    text,
    html,
    headers: { 'List-Unsubscribe': '<' + stop + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}
