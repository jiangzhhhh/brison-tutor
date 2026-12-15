"use strict";
// ===== Core: independent question bank and training state =====
function buildBank() {
  const products = new Map();
  for (let a = 2; a <= 9; a++)
    for (let b = a; b <= 9; b++) {
      const p = a * b;
      if (!products.has(p)) products.set(p, []);
      products.get(p).push([a, b]);
    }
  return products;
}
const BANK = buildBank();
function validAnswer(p, a, b) {
  return Number.isInteger(a) && Number.isInteger(b) && a >= 1 && a <= 9 && b >= 1 && b <= 9 && a * b === p;
}
function solutionsFor(p) {
  const pairs = [];
  for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (a * b === p) pairs.push([a, b]);
  return pairs;
}
function shuffle(items, random = Math.random) {
  const xs = [...items];
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}
class Trainer {
  constructor(random = Math.random) {
    this.random = random;
    this.reset();
  }
  reset() {
    this.queue = shuffle(BANK.keys(), this.random);
    this.correct = 0;
    this.wrong = 0;
    this.streak = 0;
    this.attempts = new Map();
    this.started = Date.now();
    this.current = null;
    this.next();
  }
  next() {
    if (!this.queue.length) {
      this.queue = shuffle(BANK.keys(), this.random);
      if (this.queue[0] === this.current && this.queue.length > 1) this.queue.push(this.queue.shift());
    }
    this.current = this.queue.shift();
    return this.current;
  }
  answer(a, b, skip = false) {
    const ok = !skip && validAnswer(this.current, a, b);
    const entry = this.attempts.get(this.current) || { correct: 0, wrong: 0 };
    if (ok) {
      this.correct++;
      this.streak++;
      entry.correct++;
    } else {
      this.wrong++;
      this.streak = 0;
      entry.wrong++;
      // Retry after a few other questions, rather than repeat immediately.
      if (!this.queue.includes(this.current))
        this.queue.splice(Math.min(4, this.queue.length), 0, this.current);
    }
    this.attempts.set(this.current, entry);
    return { ok, product: this.current, solutions: solutionsFor(this.current) };
  }
}
function validMultiplicationProgress(data) {
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  function validRound(r) {
    return (
      r &&
      BANK.has(r.current) &&
      Array.isArray(r.queue) &&
      r.queue.every((p) => BANK.has(p)) &&
      new Set(r.queue).size === r.queue.length &&
      [r.correct, r.wrong, r.streak, r.elapsed].every(count) &&
      r.streak <= r.correct &&
      Array.isArray(r.attempts) &&
      r.attempts.every(
        (pair) =>
          Array.isArray(pair) && BANK.has(pair[0]) && count(pair[1]?.correct) && count(pair[1]?.wrong),
      )
    );
  }
  return (
    data &&
    validRound(data.round) &&
    Array.isArray(data.historyRounds) &&
    data.historyRounds.every(validRound) &&
    [0, 1].includes(data.active) &&
    Array.isArray(data.values) &&
    data.values.length === 2 &&
    data.values.every((n) => n === null || (Number.isInteger(n) && n >= 1 && n <= 9)) &&
    typeof data.skip === "boolean" &&
    data.locked === (data.skip || data.values.every((n) => n !== null))
  );
}
