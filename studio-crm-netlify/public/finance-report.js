// Read-only financial reporting helpers. No database or network access.
export function transactionsForPeriod(transactions, mode, month) {
  const rows = Array.isArray(transactions) ? transactions : [];
  return mode === 'all' ? [...rows] : rows.filter(t => typeof t.date === 'string' && t.date.slice(0,7) === month);
}

export function financialTotals(transactions) {
  return transactions.reduce((sum, t) => {
    const cents = Number(t.amount_cents) || 0;
    if (t.kind === 'income') sum.income += cents;
    if (t.kind === 'expense') sum.expense += cents;
    sum.net = sum.income - sum.expense;
    return sum;
  }, {income: 0, expense: 0, net: 0});
}

export function monthsEndingAt(month, count=6) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isInteger(count) || count < 1 || count > 36) return [];
  const [year, value] = month.split('-').map(Number);
  return Array.from({length: count}, (_, i) => {
    const d = new Date(Date.UTC(year, value - 1 - (count - 1 - i), 1));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
  });
}
