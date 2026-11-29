import { describe, expect, it } from 'vitest';
import { HOME_CARD_KEYS, moveHomeCard, normalizeHomeLayout } from './homeLayout';

describe('home layout', () => {
  it('fills in every card when nothing is saved', () => {
    expect(normalizeHomeLayout(null).map((c) => c.key)).toEqual([...HOME_CARD_KEYS]);
  });

  it('keeps saved order and hidden flags, drops unknown keys, appends new cards', () => {
    const layout = normalizeHomeLayout([
      { key: 'recent', hidden: true },
      { key: 'nope', hidden: false },
      { key: 'stats', hidden: false },
      { key: 'recent', hidden: false },
    ]);
    expect(layout[0]).toEqual({ key: 'recent', hidden: true });
    expect(layout[1].key).toBe('stats');
    expect(layout).toHaveLength(HOME_CARD_KEYS.length);
  });

  it('moves a card and ignores moves past either end', () => {
    const layout = normalizeHomeLayout([]);
    expect(moveHomeCard(layout, 1, -1)[0].key).toBe('accounts');
    expect(moveHomeCard(layout, 0, -1)).toBe(layout);
  });
});
