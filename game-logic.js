'use strict';

const DOND = (() => {
  // Default board: $0.01 to $1,000, mean $600 (sum $15,600.01). A handful of low
  // danger cases sit under a board that leans heavy on the mid-to-high hundreds.
  const THOUSAND = Object.freeze([0.01, 10, 50, 100, 200, 300, 400, 475, 525, 550, 575, 600, 625, 650, 700, 750, 800, 825, 850, 875, 900, 925, 950, 975, 990, 1000]);
  // Previous default: the low column tops out at $20, so players have better odds of a bigger prize.
  const FAMILY = Object.freeze([0.01, 0.25, 0.50, 1, 2, 3, 5, 7, 10, 12, 15, 18, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 85, 100]);
  // The original first-night default, kept as a built-in so it is one pick away.
  const FAMILY_CLASSIC = Object.freeze([0.01, 0.05, 0.10, 0.25, 0.50, 0.75, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 70, 75, 80, 100]);
  const BIG_SPENDER = Object.freeze([0.01, 1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 72, 75, 78, 80, 85, 88, 90, 94, 97, 100]);
  const KIDS = Object.freeze([0.01, 0.05, 0.10, 0.25, 0.50, 0.75, 1, 1.50, 2, 2.50, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20]);
  const HIGH_ROLLER = Object.freeze([0.01, 1, 5, 10, 20, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400, 425, 450, 475, 490, 500]);
  const CLASSIC = Object.freeze([0.01, 1, 5, 10, 25, 50, 75, 100, 200, 300, 400, 500, 750, 1000, 5000, 10000, 25000, 50000, 75000, 100000, 200000, 300000, 400000, 500000, 750000, 1000000]);
  // Built-in presets, in picker order. The first is the default and none can be deleted.
  const PRESETS = Object.freeze([
    Object.freeze({name: "Momber's Version", amounts: THOUSAND}),
    Object.freeze({name: 'Family $100', amounts: FAMILY}),
    Object.freeze({name: 'Family $100 (Classic)', amounts: FAMILY_CLASSIC}),
    Object.freeze({name: 'Big Spender $100', amounts: BIG_SPENDER}),
    Object.freeze({name: 'Kids $20', amounts: KIDS}),
    Object.freeze({name: 'High Roller $500', amounts: HIGH_ROLLER}),
    Object.freeze({name: 'Classic TV', amounts: CLASSIC}),
  ]);
  const TITLE = 'Deal or No Deal';
  const SCHEDULE = Object.freeze([6, 5, 4, 3, 2, 1, 1, 1, 1]);
  const FACTORS = Object.freeze([0.48, 0.56, 0.64, 0.72, 0.80, 0.88, 0.95, 1.02, 1.08]);

  function defaultSettings() {
    return {title: TITLE, amounts: [...THOUSAND], muted: false};
  }

  function validateAmounts(values) {
    if (!Array.isArray(values) || values.length !== 26) return {error: 'Enter exactly 26 amounts.'};
    const numbers = [];
    const seen = new Set();
    for (const [index, value] of values.entries()) {
      const input = String(value).trim().replace(/^\$\s*/, '');
      const amount = Number(input.replaceAll(',', ''));
      if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?|\.\d{1,2})$/.test(input) || !Number.isFinite(amount) || amount <= 0) {
        return {error: 'Amount ' + (index + 1) + ' must be a positive number with up to two decimals.', index};
      }
      if (seen.has(amount)) return {error: 'Amount ' + (index + 1) + ' is repeated. Enter a unique amount.', index};
      seen.add(amount);
      numbers.push(amount);
    }
    return {amounts: numbers.sort((a, b) => a - b)};
  }

  function formatMoney(n) {
    const wholeCents = Math.abs(n * 100 - Math.round(n * 100)) < 1e-8;
    const digits = !wholeCents ? 3 : (n < 1 || !Number.isInteger(n) ? 2 : 0);
    return '$' + n.toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits});
  }

  function random() {
    if (!globalThis.crypto?.getRandomValues) return Math.random();
    return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  }

  function shuffle(amounts, rng = random) {
    const cases = [...amounts];
    for (let i = cases.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [cases[i], cases[j]] = [cases[j], cases[i]];
    }
    return cases;
  }

  function roundNice(amount) {
    const step = amount < 1 ? 0.01 : amount < 10 ? 0.05 : amount < 100 ? 1 :
      amount < 1000 ? 5 : amount < 10000 ? 50 : Math.max(500, 10 ** (Math.floor(Math.log10(amount)) - 2));
    return Number((Math.round(amount / step) * step).toFixed(2));
  }

  function strictlyInside(offer, min, max) {
    return offer > min && offer < max;
  }

  // Keep a rounded offer off min and max. Prefer roundNice; if that step is
  // coarser than the live spread, fall back to a finer rounding of the raw offer.
  function offerInsideSpread(raw, min, max) {
    let offer = roundNice(raw);
    if (strictlyInside(offer, min, max)) return offer;
    for (const digits of [2, 3, 4, 6]) {
      offer = Number(raw.toFixed(digits));
      if (strictlyInside(offer, min, max)) return offer;
    }
    const inset = Math.min(0.01, (max - min) / 2);
    if (raw >= max) {
      offer = Number((max - inset).toFixed(6));
      if (strictlyInside(offer, min, max)) return offer;
    } else if (raw <= min) {
      offer = Number((min + inset).toFixed(6));
      if (strictlyInside(offer, min, max)) return offer;
    }
    return (min + max) / 2;
  }

  /**
   * The contestant already holds a guaranteed floor of `min` (the worst remaining
   * case). The round factor and jitter apply only to the at-risk spread above
   * that floor:
   *   raw = min + (mean − min) × factor(round) × jitter
   * jitter is uniform in [0.95, 1.05]. Factors run 0.48 → 1.08, so late offers
   * can beat the average of the spread (a tempting banker) without jumping to
   * the top remaining case. When min is near $0, this matches mean × factor.
   * Round to a board-appropriate increment. If two or more distinct amounts
   * remain, keep the offer strictly between min and max so DEAL is never a
   * risk-free lock; if roundNice is coarser than the spread, use a finer step.
   * rng supplies a uniform number in [0, 1); inject () => 0.5 for neutral jitter.
   */
  function bankerOffer(remaining, round, rng = random) {
    const min = Math.min(...remaining);
    const max = Math.max(...remaining);
    const total = remaining.reduce((sum, n) => sum + n, 0);
    const mean = Number.isFinite(total) ? total / remaining.length :
      remaining.reduce((sum, n) => sum + n / remaining.length, 0);
    const raw = min + (mean - min) * FACTORS[round - 1] * (0.95 + rng() * 0.10);
    if (!(max > min)) return roundNice(raw);
    return offerInsideSpread(raw, min, max);
  }

  function newGame(settings, rng = random) {
    const validated = validateAmounts(settings.amounts);
    if (validated.error) throw new RangeError(validated.error);
    return {title: settings.title, amounts: validated.amounts, cases: shuffle(validated.amounts, rng),
      chosen: null, opened: [], round: 1, offers: [], phase: 'pick', result: null};
  }

  function remainingNumbers(game) {
    return game.cases.map((_, i) => i + 1).filter(n => !game.opened.includes(n));
  }

  // The money board follows what the room has seen, including the final cases
  // that are outside the round schedule. Wait for the prize to rise before marking it.
  function revealedCaseNumbers(game, revealComplete = false) {
    if (game.phase === 'reveal' && !revealComplete) return game.opened.slice(0, -1);
    if (!game.result || game.phase === 'finalSealed' || (game.phase === 'finalReveal' && !revealComplete)) return game.opened;
    const revealed = [...game.opened, game.chosen];
    if (game.result.other && (game.phase === 'result' || (game.phase === 'otherReveal' && revealComplete))) {
      revealed.push(game.result.other);
    }
    return revealed;
  }

  function opensLeft(game) {
    return SCHEDULE.slice(0, game.round).reduce((sum, n) => sum + n, 0) - game.opened.length;
  }

  function selectCase(game, number) {
    if (!Number.isInteger(number) || number < 1 || number > 26) return game;
    if (game.phase === 'pick') return {...game, chosen: number, phase: 'open'};
    if (game.phase !== 'open' || number === game.chosen || game.opened.includes(number)) return game;
    return {...game, opened: [...game.opened, number], phase: 'reveal'};
  }

  function finishReveal(game, rng = random) {
    if (game.phase !== 'reveal') return game;
    if (opensLeft(game) > 0) return {...game, phase: 'open'};
    const values = remainingNumbers(game).map(n => game.cases[n - 1]);
    const offer = {amount: bankerOffer(values, game.round, rng), decision: null};
    return {...game, offers: [...game.offers, offer], phase: 'call'};
  }

  function answerCall(game) {
    return game.phase === 'call' ? {...game, phase: 'line'} : game;
  }

  function hangUp(game) {
    return game.phase === 'line' ? {...game, phase: 'offer'} : game;
  }

  function showOffer(game) {
    return game.phase === 'call' ? {...game, phase: 'offer'} : game;
  }

  function decideOffer(game, deal) {
    if (game.phase !== 'offer') return game;
    const offer = game.offers[game.offers.length - 1];
    const offers = [...game.offers.slice(0, -1), {...offer, decision: deal ? 'deal' : 'no deal'}];
    if (!deal) return game.round === SCHEDULE.length ? {...game, offers, phase: 'swap'} :
      {...game, offers, round: game.round + 1, phase: 'open'};
    const caseValue = game.cases[game.chosen - 1];
    const difference = Number((offer.amount - caseValue).toFixed(2));
    return {...game, offers, phase: 'finalSealed', result: {type: 'deal', winnings: offer.amount,
      caseValue, difference, good: difference >= 0}};
  }

  function finishSwap(game, swap) {
    if (game.phase !== 'swap') return game;
    const last = remainingNumbers(game).find(n => n !== game.chosen);
    const chosen = swap ? last : game.chosen;
    const other = swap ? game.chosen : last;
    const winnings = game.cases[chosen - 1];
    return {...game, chosen, phase: 'finalSealed', result: {type: swap ? 'swap' : 'keep', winnings,
      other, otherAmount: game.cases[other - 1], good: winnings >= game.amounts[13]}};
  }

  function openMyCase(game) {
    return game.phase === 'finalSealed' ? {...game, phase: 'finalReveal'} : game;
  }

  function revealOtherCase(game) {
    if (game.phase !== 'finalReveal' || game.result.type === 'deal') return game;
    return {...game, phase: 'otherReveal'};
  }

  function showResult(game) {
    const dealRevealed = game.phase === 'finalReveal' && game.result.type === 'deal';
    return dealRevealed || game.phase === 'otherReveal' ? {...game, phase: 'result'} : game;
  }

  return {TITLE, THOUSAND, FAMILY, FAMILY_CLASSIC, BIG_SPENDER, KIDS, HIGH_ROLLER, CLASSIC, PRESETS, SCHEDULE, FACTORS, defaultSettings, validateAmounts, formatMoney,
    shuffle, roundNice, bankerOffer, newGame, remainingNumbers, revealedCaseNumbers, opensLeft, selectCase, finishReveal,
    answerCall, hangUp, showOffer, decideOffer, finishSwap, openMyCase, revealOtherCase, showResult};
})();

if (typeof window !== 'undefined') window.DOND = DOND;
if (typeof module !== 'undefined') module.exports = DOND;
