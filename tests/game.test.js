'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../game-logic.js');

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const neutral = () => 0.5;

test("a fresh board defaults to exactly Momber's Version and settings are independent", () => {
  const expected = [.01,10,50,100,200,300,400,475,525,550,575,600,625,650,700,750,800,825,850,875,900,925,950,975,990,1000];
  assert.deepEqual(G.THOUSAND, expected);
  assert.equal(G.THOUSAND[0], .01);
  assert.equal(G.THOUSAND[25], 1000);
  assert.equal(G.THOUSAND[12], 625, '$625 tops the low column');
  const sum = G.THOUSAND.reduce((total, n) => total + n, 0);
  assert.equal(Number(sum.toFixed(2)), 15600.01);
  assert.equal(Number((sum / 26).toFixed(2)), 600);
  assert.ok(G.THOUSAND.every((n, i) => i === 0 || n > G.THOUSAND[i - 1]));
  assert.ok(G.THOUSAND.filter(n => n >= 400).length >= 18, 'most cases sit in the mid-to-high hundreds');
  assert.ok(G.THOUSAND.filter(n => n <= 50).length <= 4, 'only a handful of low danger cases');
  assert.ok(G.THOUSAND.slice(1).every(n => Number.isInteger(n)), 'only $0.01 uses cents');
  const settings = G.defaultSettings();
  assert.deepEqual(settings, {title:'Deal or No Deal', amounts:expected, muted:false});
  settings.amounts.reverse();
  assert.deepEqual(G.defaultSettings().amounts, expected);
});

test('Family $100 remains the previous default board, with $20 topping the low column', () => {
  const expected = [.01,.25,.50,1,2,3,5,7,10,12,15,18,20,25,30,35,40,45,50,55,60,65,70,75,85,100];
  assert.deepEqual(G.FAMILY, expected);
  assert.equal(G.FAMILY[12], 20, '$20 tops the low column');
});

test('Fisher–Yates assigns each prize once to cases 1–26, using injected or system randomness', () => {
  const cases = G.shuffle(G.THOUSAND, seeded(12));
  assert.deepEqual(cases, G.shuffle(G.THOUSAND, seeded(12)));
  assert.notDeepEqual(cases, G.THOUSAND);
  for (const rng of [undefined,undefined,undefined,seeded(42), () => 0, () => .999999]) {
    const game = G.newGame(G.defaultSettings(), rng);
    assert.deepEqual([...game.cases].sort((a,b) => a-b), G.THOUSAND);
    assert.deepEqual(G.remainingNumbers(game), Array.from({length:26}, (_, i) => i + 1));
  }
});

test('amounts accept both exact presets and sort currency inputs without mutating them', () => {
  const classic = [.01,1,5,10,25,50,75,100,200,300,400,500,750,1000,5000,10000,25000,50000,75000,100000,200000,300000,400000,500000,750000,1000000];
  assert.deepEqual(G.CLASSIC, classic);
  for (const preset of [G.THOUSAND, G.FAMILY, classic]) {
    const fields = [...preset].reverse().map(G.formatMoney);
    const original = [...fields];
    assert.deepEqual(G.validateAmounts(fields), {amounts:preset});
    assert.deepEqual(fields, original);
  }
});

test("built-in presets are seven named, valid, sorted boards with Momber's Version first as the default", () => {
  assert.deepEqual(G.PRESETS.map(p => p.name), ["Momber's Version", 'Family $100', 'Family $100 (Classic)', 'Big Spender $100',
    'Kids $20', 'High Roller $500', 'Classic TV']);
  assert.equal(G.PRESETS[0].amounts, G.THOUSAND);
  assert.deepEqual(G.defaultSettings().amounts, G.PRESETS[0].amounts);
  assert.deepEqual(G.FAMILY_CLASSIC, [.01,.05,.10,.25,.50,.75,1,2,3,4,5,6,8,10,12,15,20,25,30,40,50,60,70,75,80,100]);
  assert.deepEqual(G.BIG_SPENDER, [.01,1,5,10,15,20,25,30,35,40,45,50,55,60,65,70,72,75,78,80,85,88,90,94,97,100]);
  assert.deepEqual(G.KIDS, [.01,.05,.10,.25,.50,.75,1,1.5,2,2.5,3,4,5,6,7,8,9,10,11,12,13,14,15,16,18,20]);
  assert.deepEqual(G.HIGH_ROLLER, [.01,1,5,10,20,25,50,75,100,125,150,175,200,225,250,275,300,325,350,375,400,425,450,475,490,500]);
  assert.equal(G.PRESETS[6].amounts, G.CLASSIC);
  const tops = {"Momber's Version":1000, 'Family $100':100, 'Family $100 (Classic)':100, 'Big Spender $100':100, 'Kids $20':20, 'High Roller $500':500, 'Classic TV':1000000};
  for (const {name, amounts} of G.PRESETS) {
    assert.ok(Object.isFrozen(amounts), name);
    assert.deepEqual(G.validateAmounts([...amounts].reverse().map(G.formatMoney)), {amounts:[...amounts]}, name);
    assert.equal(amounts[0], .01, name);
    assert.equal(amounts[25], tops[name], name);
    const game = G.newGame({title:'t', amounts}, seeded(3));
    assert.deepEqual([...game.cases].sort((a,b) => a-b), [...amounts], name);
  }
});

test('amounts reject wrong counts, blanks, duplicates, nonpositive, nonfinite and overprecise entries', () => {
  for (const n of [25, 27]) assert.ok(G.validateAmounts(Array(n).fill(1)).error);
  for (const value of [0, -1, '  ', NaN, Infinity, '.255', '7.000', '1,2', '$2.00', undefined]) {
    const fields = [...G.FAMILY];
    fields[2] = value;
    assert.equal(G.validateAmounts(fields).index, value === '$2.00' ? G.FAMILY.indexOf(2) : 2);
    assert.ok(G.validateAmounts(fields).error);
    assert.throws(() => G.newGame({amounts:fields}), RangeError);
  }
});

test('formatMoney uses cents, thousands separators, and no decimal suffix for whole dollars', () => {
  for (const [n, expected] of [[.01,'$0.01'],[.05,'$0.05'],[.1,'$0.10'],[.25,'$0.25'],[.75,'$0.75'],
    [1,'$1'],[2.5,'$2.50'],[12.75,'$12.75'],[99.5,'$99.50'],[100,'$100'],[1000,'$1,000'],[1000000,'$1,000,000'],
    [.016,'$0.016']]) {
    assert.equal(G.formatMoney(n), expected);
  }
});

test('roundNice uses board-appropriate increments at every scale', () => {
  for (const [input, output] of [[.126,.13],[1.07,1.05],[9.96,9.95],[10.8,11],[60.6,61],
    [104,105],[999,1000],[1064,1050],[12345,12500],[674321,674000]]) {
    assert.equal(G.roundNice(input), output);
  }
});

test('offers apply the round factor to the spread above min over 900 random remaining boards', () => {
  assert.equal(G.FACTORS.length, 9);
  assert.ok(G.FACTORS[0] >= .40 && G.FACTORS[0] <= .55);
  assert.ok(G.FACTORS[8] >= 1 && G.FACTORS[8] <= 1.15);
  const rng = seeded(713);
  for (let round = 1; round <= 9; round++) {
    if (round > 1) assert.ok(G.FACTORS[round-1] >= G.FACTORS[round-2]);
    for (let i = 0; i < 100; i++) {
      const board = G.shuffle(i % 2 ? G.THOUSAND : G.CLASSIC, rng).slice(0, 2 + Math.floor(rng() * 25));
      const min = Math.min(...board), max = Math.max(...board);
      const ev = board.reduce((sum, n) => sum+n, 0) / board.length;
      for (const r of [0,.5,.999999,rng()]) {
        const offer = G.bankerOffer(board, round, () => r);
        const raw = min + (ev - min) * G.FACTORS[round-1] * (.95 + r * .1);
        if (max > min) {
          assert.ok(offer > min && offer < max, `offer ${offer} not inside (${min}, ${max})`);
          const nice = G.roundNice(raw);
          if (nice > min && nice < max) assert.equal(offer, nice);
          else assert.ok(Math.abs(offer - raw) <= Math.max(0.01, (max - min) / 2),
            `finer offer ${offer} drifted from raw ${raw} on (${min}, ${max})`);
        } else {
          assert.equal(offer, G.roundNice(raw));
        }
      }
    }
  }
  assert.equal(G.bankerOffer([75,80], 1, neutral), 76);
  const tightDollar = G.bankerOffer([99,100], 9, () => .99999);
  assert.ok(tightDollar > 99 && tightDollar < 100);
});

test('Family $100 offers rise round over round on average and never exceed the top remaining case', () => {
  const rng = seeded(2026);
  const sums = Array(9).fill(0);
  const games = 2000;
  for (let g = 0; g < games; g++) {
    const left = G.shuffle(G.FAMILY, rng);
    let pool = left.slice();
    for (let round = 1; round <= 9; round++) {
      pool = pool.slice(G.SCHEDULE[round-1]);
      const offer = G.bankerOffer(pool, round, rng);
      const min = Math.min(...pool), max = Math.max(...pool);
      assert.ok(offer < max, `round ${round} offer ${offer} >= max ${max}`);
      assert.ok(offer > min, `round ${round} offer ${offer} <= min ${min}`);
      sums[round-1] += offer / (pool.reduce((a, b) => a + b, 0) / pool.length);
    }
  }
  const avgRatio = sums.map(s => s / games);
  for (let i = 1; i < 9; i++) assert.ok(avgRatio[i] > avgRatio[i-1], `ratio fell at round ${i+1}: ${avgRatio}`);
  // Wide spreads stay realistic; a late factor above 1 cannot reach the top case.
  assert.equal(G.bankerOffer([0.01, 100], 9, () => .99999), 57);
  const lateTight = G.bankerOffer([90, 100], 9, () => .99999);
  assert.ok(lateTight > 90 && lateTight < 100);
  assert.equal(G.bankerOffer([80, 100], 8, neutral), 90);
});

test("Momber's Version offers rise round over round on average and never exceed the top remaining case", () => {
  const rng = seeded(1000);
  const sums = Array(9).fill(0);
  const games = 2000;
  for (let g = 0; g < games; g++) {
    const left = G.shuffle(G.THOUSAND, rng);
    let pool = left.slice();
    for (let round = 1; round <= 9; round++) {
      pool = pool.slice(G.SCHEDULE[round-1]);
      const offer = G.bankerOffer(pool, round, rng);
      const min = Math.min(...pool), max = Math.max(...pool);
      assert.ok(offer < max, `round ${round} offer ${offer} >= max ${max}`);
      assert.ok(offer > min, `round ${round} offer ${offer} <= min ${min}`);
      sums[round-1] += offer / (pool.reduce((a, b) => a + b, 0) / pool.length);
    }
  }
  const avgRatio = sums.map(s => s / games);
  for (let i = 1; i < 9; i++) assert.ok(avgRatio[i] > avgRatio[i-1], `ratio fell at round ${i+1}: ${avgRatio}`);
  assert.equal(G.bankerOffer([...G.THOUSAND], 1, neutral), 290);
  assert.equal(G.bankerOffer([0.01, 1000], 9, () => .99999), 565);
  assert.equal(G.bankerOffer([990, 1000], 9, () => .99999), 995);
  assert.equal(G.bankerOffer([800, 1000], 8, neutral), 900);
  assert.equal(G.formatMoney(1000), '$1,000');
  assert.equal(G.formatMoney(0.01), '$0.01');
});

function assertInside(offer, min, max, label) {
  assert.ok(offer > min && offer < max, `${label}: offer ${offer} not strictly inside (${min}, ${max})`);
}

test('tight late spreads keep banker offers realistic and strictly inside the live range', () => {
  for (const round of [1,2,3,4,5,6,7,8,9]) {
    for (const r of [0, 0.5, 0.9999, 1]) {
      const offer = G.bankerOffer([575, 650], round, () => r);
      assertInside(offer, 575, 650, `[575, 650] round ${round} rng ${r}`);
      assert.notEqual(offer, 650);
      assert.ok(offer < 640, `[575, 650] round ${round} hugged max with ${offer}`);
    }
  }
  for (const r of [0, 0.5, 0.9999, 1]) {
    const offer = G.bankerOffer([575, 650], 9, () => r);
    assert.ok(offer >= 605 && offer <= 625, `round 9 [575, 650] offer ${offer} should sit near the midpoint`);
  }
  assert.equal(G.bankerOffer([575, 650], 9, neutral), 615);

  for (const pair of [[975, 1000], [990, 1000]]) {
    for (const round of [1, 8, 9]) {
      for (const r of [0, 0.5, 0.9999, 1]) {
        const offer = G.bankerOffer(pair, round, () => r);
        assertInside(offer, pair[0], pair[1], `${pair} round ${round} rng ${r}`);
      }
    }
  }
  assert.equal(G.bankerOffer([975, 1000], 9, () => .99999), 990);
  assert.equal(G.bankerOffer([990, 1000], 9, () => .99999), 995);

  for (const pair of [[0.01, 1000], [0.01, 1], [0.01, 0.02]]) {
    for (const round of [1, 9]) {
      for (const r of [0, 0.5, 0.9999, 1]) {
        const offer = G.bankerOffer(pair, round, () => r);
        assertInside(offer, pair[0], pair[1], `${pair} round ${round} rng ${r}`);
      }
    }
  }
  assert.equal(G.bankerOffer([0.01, 1000], 9, () => .99999), 565);
  assert.equal(G.bankerOffer([0.01, 1], 9, () => .99999), 0.57);

  for (let i = 0; i < G.THOUSAND.length; i++) {
    for (let j = i + 1; j < G.THOUSAND.length; j++) {
      const pair = [G.THOUSAND[i], G.THOUSAND[j]];
      for (const r of [0, 0.5, 0.9999, 1]) {
        const offer = G.bankerOffer(pair, 9, () => r);
        assertInside(offer, pair[0], pair[1], `Momber pair ${pair} rng ${r}`);
      }
    }
  }
});

function playUntilOffer(game) {
  const n = G.opensLeft(game);
  const choices = G.remainingNumbers(game).filter(number => number !== game.chosen);
  for (const number of choices.slice(0,n)) {
    game = G.selectCase(game, number);
    assert.equal(game.phase,'reveal');
    game = G.finishReveal(game,neutral);
  }
  assert.equal(game.phase,'call');
  const remaining = G.remainingNumbers(game).map(n => game.cases[n-1]);
  assert.ok(remaining.includes(game.cases[game.chosen-1]));
  assert.equal(game.offers.at(-1).amount,G.bankerOffer(remaining,game.round,neutral));
  return G.showOffer(game);
}

function contestant(chosen = 1) {
  return G.selectCase(G.newGame(G.defaultSettings(), () => .999999), chosen);
}

test('nine rounds open 24 distinct cases and keep or swap pays the correct final pair', () => {
  assert.deepEqual(G.SCHEDULE,[6,5,4,3,2,1,1,1,1]);
  assert.equal(G.SCHEDULE.reduce((sum,n) => sum+n),24);
  let game = contestant();
  for (const [index,count] of G.SCHEDULE.entries()) {
    assert.equal(game.round,index+1);
    assert.equal(G.opensLeft(game),count);
    game = G.decideOffer(playUntilOffer(game), false);
  }
  assert.equal(game.phase,'swap');
  assert.deepEqual(G.remainingNumbers(game), [1,26]);
  assert.equal(game.offers.length, 9);
  assert.ok(game.offers.every(offer => offer.decision === 'no deal'));
  for (const swap of [true,false]) {
    const sealed = G.finishSwap(game,swap);
    assert.equal(sealed.phase,'finalSealed');
    assert.equal(G.revealOtherCase(sealed),sealed);
    assert.equal(G.showResult(sealed),sealed);
    const final = G.openMyCase(sealed);
    assert.equal(final.phase,'finalReveal');
    assert.equal(final.chosen,swap ? 26 : 1);
    assert.equal(final.result.other,swap ? 1 : 26);
    assert.equal(final.result.otherAmount,swap ? .01 : 1000);
    assert.equal(final.result.winnings,swap ? 1000 : .01);
    assert.equal(final.result.good,swap);
    assert.equal(G.showResult(final),final);
    const other = G.revealOtherCase(final);
    assert.equal(other.phase,'otherReveal');
    assert.equal(G.revealOtherCase(other),other);
    const completed = G.showResult(JSON.parse(JSON.stringify(other)));
    assert.equal(completed.phase,'result');
    assert.deepEqual(completed.result,final.result);
  }
});

test('early and mid-game deals compare the fixed offer with the contestant’s own case', () => {
  for (const chosen of [1,26]) {
    for (const round of [1,5]) {
      let game = contestant(chosen);
      while (game.round < round) game = G.decideOffer(playUntilOffer(game),false);
      const offer = playUntilOffer(game);
      const sealed = G.decideOffer(offer,true);
      assert.equal(sealed.phase,'finalSealed');
      assert.equal(G.showResult(sealed),sealed);
      const final = G.openMyCase(sealed);
      assert.equal(G.revealOtherCase(final),final);
      assert.equal(G.showResult(final).phase,'result');
      assert.equal(final.result.winnings,offer.offers.at(-1).amount);
      assert.equal(final.result.caseValue,game.cases[chosen-1]);
      assert.equal(final.result.good,chosen === 1);
      assert.equal(final.offers.at(-1).decision,'deal');
      assert.equal(final.result.difference,Number((final.result.winnings-final.result.caseValue).toFixed(2)));
    }
  }
  const tied = G.decideOffer({...playUntilOffer(contestant()),offers:[{amount:.01,decision:null}]},true);
  assert.equal(tied.result.good,true);
  assert.equal(tied.result.difference,0);
});

test('money board marks each amount when its case is revealed, including both final cases', () => {
  const reveal = G.selectCase(contestant(), 2);
  assert.equal(reveal.phase, 'reveal');
  assert.deepEqual(G.revealedCaseNumbers(reveal), []);
  assert.deepEqual(G.revealedCaseNumbers(reveal, true), [2]);

  let game = contestant();
  for (const count of G.SCHEDULE) {
    assert.equal(G.opensLeft(game), count);
    game = G.decideOffer(playUntilOffer(game), false);
  }
  for (const swap of [false, true]) {
    const sealed = G.finishSwap(game, swap);
    assert.deepEqual(G.revealedCaseNumbers(sealed, true), game.opened);
    const chosen = G.openMyCase(sealed);
    const first = [...game.opened, chosen.chosen];
    const both = [...first, chosen.result.other];
    assert.deepEqual(G.revealedCaseNumbers(chosen), game.opened);
    assert.deepEqual(G.revealedCaseNumbers(chosen, true), first);
    const other = G.revealOtherCase(chosen);
    assert.deepEqual(G.revealedCaseNumbers(other), first);
    assert.deepEqual(G.revealedCaseNumbers(other, true), both);
    assert.deepEqual(G.revealedCaseNumbers(G.showResult(other)), both);
    assert.equal(new Set(both).size, 26);
  }
  const deal = G.decideOffer(playUntilOffer(contestant()), true);
  assert.deepEqual(G.revealedCaseNumbers(G.showResult(G.openMyCase(deal))), [...deal.opened, deal.chosen]);
});

test('wrong-phase and repeated inputs cannot open the held case or duplicate a transition', () => {
  const game = contestant();
  for (const n of [0,27,1,1.5]) assert.equal(G.selectCase(game,n),game);
  assert.equal(G.finishReveal(game),game);
  assert.equal(G.openMyCase(game),game);
  assert.equal(G.showOffer(game),game);
  assert.equal(G.decideOffer(game,true),game);
  assert.equal(G.finishSwap(game,false),game);
  assert.equal(G.showResult(game),game);
  const reveal = G.selectCase(game,2);
  assert.equal(G.selectCase(reveal,3),reveal);
  const reopened = G.finishReveal(reveal);
  assert.equal(G.selectCase(reopened,2),reopened);
});
