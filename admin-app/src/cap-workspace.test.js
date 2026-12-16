import { describe, expect, it } from 'vitest';
import { chapterFromQuery, pushChapter, withChapter, wsMode } from './cap-workspace.js';

describe('wsMode', () => {
  it('three zones on wide desktop, rail on medium, off on phone or narrow', () => {
    expect(wsMode(1440)).toBe('three');
    expect(wsMode(1280)).toBe('three');
    expect(wsMode(1100)).toBe('rail');
    expect(wsMode(900)).toBe('rail');
    expect(wsMode(899)).toBe('off');
    expect(wsMode(390)).toBe('off');
    expect(wsMode(1440, true)).toBe('off');
    expect(wsMode(undefined)).toBe('off');
  });
});

describe('chapter in query', () => {
  it('reads, sets and removes ch without touching ctx/step', () => {
    expect(chapterFromQuery('ctx=a&ch=c3')).toBe('c3');
    expect(chapterFromQuery('')).toBe(null);
    expect(withChapter('ctx=a&step=x', 'c2')).toBe('ctx=a&step=x&ch=c2');
    expect(withChapter('ctx=a&ch=c2', null)).toBe('ctx=a');
  });
  it('pushes a history entry only when the hash changes', () => {
    const calls = [];
    const hist = { pushState: (_s, _t, u) => calls.push(u) };
    pushChapter('c1', { hash: '#/leaders/capstones/7?ctx=a' }, hist);
    pushChapter(null, { hash: '#/leaders/capstones/7' }, hist);
    expect(calls).toEqual(['#/leaders/capstones/7?ctx=a&ch=c1']);
  });
  it('replaces the entry when moving between chapters in an open reader', () => {
    const calls = [];
    const hist = { pushState: (_s, _t, u) => calls.push(['push', u]), replaceState: (_s, _t, u) => calls.push(['replace', u]) };
    pushChapter('c2', { hash: '#/leaders/capstones/7?ch=c1' }, hist, true);
    expect(calls).toEqual([['replace', '#/leaders/capstones/7?ch=c2']]);
  });
});
