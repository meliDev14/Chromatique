'use strict';

// Shared, one-shot view transitions for navigation, scrolling and new results.
const ChromatiqueMotion = (() => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pending = new Set();
  const running = new Set();
  const clear = node => {
    observer?.unobserve(node);
    pending.delete(node);
    running.delete(node);
    node.classList.remove('motion-pending', 'motion-reveal');
    node.style.removeProperty('--motion-delay');
  };
  const start = node => {
    observer?.unobserve(node);
    pending.delete(node);
    if (!node.isConnected || preference.matches) return clear(node);
    node.classList.remove('motion-pending');
    node.classList.add('motion-reveal');
    running.add(node);
  };
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting && pending.has(entry.target)) start(entry.target);
        }
      }, { threshold: 0, rootMargin: '0px 0px -12px 0px' })
    : null;

  function reveal(elements, stagger = 65) {
    Array.from(elements).forEach((node, index) => {
      clear(node);
      if (preference.matches || !node.isConnected || node.contains(document.activeElement)) return;
      node.style.setProperty('--motion-delay', Math.min(index * stagger, 260) + 'ms');
      if (observer) {
        node.classList.add('motion-pending');
        pending.add(node);
        observer.observe(node);
      } else {
        start(node);
      }
    });
  }

  function reset(root) {
    for (const node of [...pending, ...running]) {
      if (!node.isConnected || root === node || root.contains(node)) clear(node);
    }
  }

  document.addEventListener('animationend', event => {
    if (event.animationName === 'chromatique-reveal') clear(event.target);
  });
  document.addEventListener('focusin', event => {
    // Never leave keyboard-focused controls invisible during a reveal.
    for (const node of [...pending, ...running]) {
      if (node.contains(event.target)) clear(node);
    }
  });
  preference.addEventListener?.('change', () => {
    if (preference.matches) for (const node of [...pending, ...running]) clear(node);
  });

  function scrollTo(node) {
    node.scrollIntoView({ behavior: preference.matches ? 'instant' : 'smooth', block: 'start' });
  }

  return { reveal, reset, scrollTo };
})();
