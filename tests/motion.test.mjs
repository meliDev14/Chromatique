import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../wwwroot/motion.js', import.meta.url), 'utf8');

function setup(reduced = false, withObserver = true) {
  const listeners = new Map();
  const observed = new Set();
  const preference = { matches: reduced, addEventListener(event, fn) { listeners.set(event, fn); } };
  let notify;
  class Observer {
    constructor(fn) { notify = fn; }
    observe(node) { observed.add(node); }
    unobserve(node) { observed.delete(node); }
  }
  const context = vm.createContext({
    window: { matchMedia: () => preference },
    document: { addEventListener(event, fn) { listeners.set(event, fn); } },
    ...(withObserver ? { IntersectionObserver: Observer } : {})
  });
  vm.runInContext(source + '\nthis.motion = ChromatiqueMotion;', context);
  function node() {
    const classes = new Set(), styles = new Map();
    return {
      isConnected: true, classes, styles,
      classList: { add: c => classes.add(c), remove: (...names) => names.forEach(c => classes.delete(c)) },
      style: { setProperty: (k,v) => styles.set(k,v), removeProperty: k => styles.delete(k) },
      contains(other) { return other === this; },
      scrollIntoView(options) { this.scrollOptions = options; }
    };
  }
  return { motion: context.motion, observed, node, preference, listeners,
    enter(target) { notify([{ target, isIntersecting: true }]); },
    leave(target) { notify([{ target, isIntersecting: false }]); }
  };
}

test('scroll reveals wait for the viewport, stagger and run once', () => {
  const { motion, observed, node, enter, leave, listeners } = setup();
  const first = node(), second = node();
  motion.reveal([first, second], 65);
  assert.ok(first.classes.has('motion-pending'));
  assert.equal(second.styles.get('--motion-delay'), '65ms');
  leave(first);
  assert.ok(first.classes.has('motion-pending'));
  enter(first);
  assert.ok(first.classes.has('motion-reveal'));
  assert.ok(!first.classes.has('motion-pending'));
  assert.ok(!observed.has(first));
  listeners.get('animationend')({ animationName: 'chromatique-reveal', target: first });
  assert.equal(first.classes.size, 0);
  assert.equal(first.styles.size, 0);
  enter(first);
  assert.equal(first.classes.size, 0);
  motion.reveal([first]);
  assert.ok(observed.has(first));
});

test('reduced motion, keyboard focus and replaced results stay visible', () => {
  const { motion, observed, node, preference, listeners } = setup();
  const old = node(), focused = node(), fresh = node();
  motion.reveal([old, focused, fresh]);
  motion.reset(old);
  assert.ok(!observed.has(old));
  assert.equal(old.classes.size, 0);
  listeners.get('focusin')({ target: focused });
  assert.equal(focused.classes.size, 0);
  preference.matches = true;
  listeners.get('change')();
  assert.equal(fresh.classes.size, 0);
  assert.equal(observed.size, 0);
  motion.reveal([fresh]);
  assert.equal(fresh.classes.size, 0);
  motion.scrollTo(fresh);
  assert.equal(fresh.scrollOptions.behavior, 'instant');
});

test('fallback without IntersectionObserver reveals immediately', () => {
  const { motion, node } = setup(false, false);
  const item = node();
  motion.reveal([item]);
  assert.ok(item.classes.has('motion-reveal'));
  motion.scrollTo(item);
  assert.equal(item.scrollOptions.behavior, 'smooth');
});
