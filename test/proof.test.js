// Run with: node --test
const test = require('node:test'), assert = require('node:assert'), P = require('../proof.js');
const T = '2026-12-26', kind = (t, o) => P.scan(t, T, o).kind;

test('closed rounds are never shown as open', () => {
  for (const t of ['Applications closed on 1 March 2024.', 'Last date to apply: 15th June, 2026', 'Deadline: March 31, 2025', 'Apply by 30/06/2025', 'Registrations are now closed.', 'This position has been filled.',
    'We are no longer accepting applications.', 'Registration: Closed', 'The application deadline has passed.', 'Applications for the Summer Fellowship are closed', 'Application window: opens 1 January 2026, closes 28 February 2026'])
    assert.equal(kind(t), 'closed', t);
});
test('a future deadline means open, with the date and the words that prove it', () => {
  const r = P.scan('Summer School\nApplications close on 15 February 2027. Bring a laptop.', T);
  assert.deepEqual([r.kind, r.date], ['open', '2027-02-15']); assert.match(r.quote, /close on 15 February 2027/);
  assert.equal(kind('Last date for registration: 10-Jan-2027'), 'open');
  assert.equal(kind('Round 1 deadline 10 October 2026. Round 2 deadline 20 January 2027.'), 'open');
  assert.equal(kind('The 2025 round is closed. Applications for 2027 close on 5 March 2027.'), 'open');
});
test('a round that has not started is opening soon', () => {
  const r = P.scan('Applications open on 5 January 2027 and close on 1 March 2027.', T);
  assert.deepEqual([r.kind, r.date], ['soon', '2027-01-05']);
});
test('the way real Indian internship pages write their dates', () => { // wording collected from live pages in December 2026
  const is = (want, t, date) => { const r = P.scan(t, T); assert.equal(r.kind, want, t); if (date) assert.equal(r.date, date, t); };
  is('closed', 'Milestone Date\nApplications Open 5 Apr 2026\nApplications Close 18 Apr 2026\nProgram dates 16 May – 10 Jul 2026');
  is('closed', '- Application Start Date: 10 September 2026\n- Application Deadline: 30 November 2026\n- Selection Announcement: March–April 2027\n- Fellowship Period: During 2027', '2026-11-30');
  is('closed', 'The last date for receipt of applications online is 30 November 2026.', '2026-11-30');
  is('open', '- Registration Deadline: 15 January 2027, 4:00 PM IST\n- Internship Start Date: 18 January 2027\n- Internship End Date: 12 February 2027', '2027-01-15');
  is('closed', 'Registration Start Date 02/05/2026\nLast Date of Registration 24/05/2026');
  is('closed', 'Due date for submission online form 10.03.2026 14.03.2026 (Extended)');
  is('open', 'Due date for submission 10.12.2026 10.01.2027 (Extended)', '2027-01-10');
  is('closed', 'Last Date Of Registration \n 10 March 2026\n\nList Of Selected Candidates \n16 March 2026');
  is('closed', 'Last date for registration – 2.06.2025', '2025-06-02');
  is('closed', 'Internship 2025\n\nBatch Full - Registrations Closed');
  is('old', 'Batch 1 11 May 2026 05 June 2026 60\nBatch 2 08 June 2026 03 July 2026 40 Apply Now');
  is('old', 'SUMMER INTERNSHIP\n\n2026\nJune-July 2026, VLSI Design Lab');
  is('unsure', 'Posted 12 October 2026. Hardware intern, summer. Apply now.');
});
test('no proof means not confirmed', () => {
  assert.equal(kind('VLSI Design Intern, Bengaluru. Apply now. Posted for 2027 graduates.'), 'unsure');
  assert.equal(kind('Apply by 15 February'), 'unsure'); // no year
  assert.equal(kind('Deadline 03/04/2026'), 'unsure'); // 3 April or March 4?
  assert.equal(kind('Published on 3 March 2026. A great programme for students.'), 'unsure');
});
test('pages about old rounds are marked old', () => assert.equal(P.scan('Internship 2023: selected students and photos', T).kind, 'old'));
test('always open needs the page to say so', () => {
  assert.equal(kind('Applications are reviewed on a rolling basis.'), 'always');
  assert.equal(kind('Self-paced. Enroll for free.', { course: true }), 'always');
  assert.equal(kind('Enroll now for our bootcamp'), 'unsure');
});
test('the AI cannot invent a deadline, a reason or a fact', () => {
  const page = 'Research internship 2027. Open to second year students. Stipend of Rs 10,000 per month.';
  const r = { deadline: '2027-03-01', deadline_quote: 'Apply before 1 March 2027', matches: [{ yours: 'Second year', quote: 'Open to second year students' }, { yours: 'Maths', quote: 'maths students welcome' }], facts: [{ label: 'Stipend', value: 'Rs 10,000', quote: 'Stipend of Rs 10,000 per month' }, { label: 'Length', value: '8 weeks', quote: 'eight weeks long' }] };
  assert.equal(P.settle(r, page, T).length, 1);
  assert.equal(r.status.kind, 'unsure'); assert.equal(r.matches.length, 1); assert.equal(r.facts.length, 1);
});
test('the forecast repeats the time of year of past rounds', () => {
  const page = 'Applications Open 5 Apr 2026\nApplications Close 18 Apr 2026', older = 'Applications open on 28 March 2025. Applications close on 15 April 2025.';
  const one = P.forecast(P.rounds(page, 'u', T), T); assert.deepEqual([one.kind, one.rounds.length], ['opens', 1]); assert.equal(P.roughly(one.date), 'early April 2027');
  const two = P.forecast(P.rounds(page, 'u', T).concat(P.rounds(older, 'v', T)), T); assert.equal(two.rounds.length, 2); assert.match(two.date, /^2027-04-0[12]$|^2027-03-31$/);
  const ends = P.forecast(P.rounds('The last date for receipt of applications online is 30 November 2026.', 'u', T), T); assert.equal(ends.kind, 'closes'); assert.equal(P.roughly(ends.date), 'late November 2027');
});
test('no forecast from very old rounds, and rounds that disagree are left out', () => {
  assert.equal(P.forecast(P.rounds('Deadline: 1 March 2022', 'u', T), T), null);
  assert.equal(P.forecast(P.rounds('Deadline: 1 March 2026', 'u', T).concat(P.rounds('Deadline: 1 September 2025', 'v', T)), T).rounds.length, 1);
});
test('past rounds must belong to the same programme', () => {
  assert.ok(P.same('GRISHMA UG Internship', 'IIT Kharagpur', 'GRISHMA — UG Internship 2025', 'https://kriti.iitkgp.ac.in/programs/grishma'));
  assert.ok(!P.same('GRISHMA UG Internship', 'IIT Kharagpur', 'SURGE summer programme at IIT Kanpur', 'https://surge.iitk.ac.in'));
  assert.ok(!P.same('Summer Research Fellowship', 'IIT Delhi', 'Best summer programs 2027 for college students', 'https://example.com/blog'));
});
test('a saved result closes by itself when its deadline passes', () => assert.equal(P.current({ kind: 'open', date: '2027-01-10' }, '2027-01-11').kind, 'closed'));
test('email addresses come from the page', () => assert.deepEqual(P.emails('Write to Summer_Team@good.example.edu. Logo@2x.png'), ['summer_team@good.example.edu']));
