import test from 'node:test';
import assert from 'node:assert/strict';
import {transactionsForPeriod,financialTotals,monthsEndingAt} from '../public/finance-report.js';

const records = [
  {id:'1',kind:'expense',amount_cents:285700,date:'2026-11-23',category:'Техника'},
  {id:'2',kind:'income',amount_cents:39000,date:'2026-12-01',category:'Reels'},
  {id:'3',kind:'expense',amount_cents:5000,date:'2026-12-01',category:'Софтуер'},
  {id:'4',kind:'income',amount_cents:10000,date:'2026-10-15',category:'Видео'}
];

test('Monthly view includes only selected month, even across year boundary', () => {
  assert.deepEqual(transactionsForPeriod(records,'month','2026-11').map(x=>x.id), ['1']);
  assert.deepEqual(transactionsForPeriod(records,'month','2026-12').map(x=>x.id), ['2','3']);
  assert.deepEqual(transactionsForPeriod(records,'month','2027-01'), []);
});

test('All-time view includes all existing records without modifying source', () => {
  const before=JSON.stringify(records);
  const all=transactionsForPeriod(records,'all','2026-12');
  assert.deepEqual(all.map(x=>x.id),['1','2','3','4']);
  assert.notStrictEqual(all,records);
  assert.equal(JSON.stringify(records),before);
});

test('Financial figures use received income and paid expense, not project pipeline', () => {
  assert.deepEqual(financialTotals(transactionsForPeriod(records,'all','2026-12')), {income:49000,expense:290700,net:-241700});
  assert.deepEqual(financialTotals(transactionsForPeriod(records,'month','2026-11')), {income:0,expense:285700,net:-285700});
  assert.deepEqual(financialTotals(transactionsForPeriod(records,'month','2026-12')), {income:39000,expense:5000,net:34000});
  assert.deepEqual(financialTotals([]), {income:0,expense:0,net:0});
});

test('Chart months follow selected month including year transitions', () => {
  assert.deepEqual(monthsEndingAt('2026-02',4),['2025-11','2025-12','2026-01','2026-02']);
  assert.equal(monthsEndingAt('2026-11',6).at(-1),'2026-11');
});
