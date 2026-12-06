import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { ReaderScreen } from './ReaderScreen';
import { assembleDoc, diffVideos, flattenDoc } from '../data/docOps';
import type { Video } from '../model/types';

afterEach(cleanup);

const twoSentences = (flag?: boolean): Video => ({
  id: 'v', title: 'T', ...(flag ? { sentencesSplit: true } : {}),
  sections: [{ id: 's1', text: 'Prima frază. A doua frază.', originalText: 'Prima frază. A doua frază.', location: null, done: false, updatedAt: 1 }],
});
const cards = (c: Element) => c.querySelectorAll('[data-section]').length;

describe('split on open runs once per video', () => {
  test('a video that has not been split yet is split on open, and marked', () => {
    const onChange = vi.fn();
    const r = render(<ReaderScreen video={twoSentences()} recents={[]} fontScale={1} onFontScale={() => {}} onChange={onChange} now={() => 5} />);
    expect(cards(r.container)).toBe(2);
    expect(onChange.mock.calls.at(-1)![0].sentencesSplit).toBe(true);
  });

  test('a marked video is left alone even if a card equals its imported paragraph', () => {
    const onChange = vi.fn();
    const r = render(<ReaderScreen video={twoSentences(true)} recents={[]} fontScale={1} onFontScale={() => {}} onChange={onChange} now={() => 5} />);
    expect(cards(r.container)).toBe(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('join, leave and come back: still joined', () => {
    const v: Video = {
      id: 'v', title: 'T',
      sections: [
        { id: 'a', text: 'Una.', originalText: 'Una.', location: null, done: false, updatedAt: 1 },
        { id: 'b', text: 'Doua.', originalText: 'Doua.', location: null, done: false, updatedAt: 1 },
      ],
    };
    let saved = v;
    const first = render(<ReaderScreen video={v} recents={[]} fontScale={1} onFontScale={() => {}} onChange={(x) => { saved = x; }} now={() => 5} />);
    fireEvent.click(first.container.querySelector('.gap-join')!);
    expect(cards(first.container)).toBe(1);
    cleanup();
    const again = render(<ReaderScreen video={saved} recents={[]} fontScale={1} onFontScale={() => {}} onChange={() => {}} now={() => 6} />);
    expect(cards(again.container)).toBe(1);
  });

  test('undoing a join keeps the marker', () => {
    const v: Video = {
      id: 'v', title: 'T',
      sections: [
        { id: 'a', text: 'Una.', originalText: 'Una.', location: null, done: false, updatedAt: 1 },
        { id: 'b', text: 'Doua.', originalText: 'Doua.', location: null, done: false, updatedAt: 1 },
      ],
    };
    const onChange = vi.fn();
    const r = render(<ReaderScreen video={v} recents={[]} fontScale={1} onFontScale={() => {}} onChange={onChange} now={() => 5} />);
    fireEvent.click(r.container.querySelector('.gap-join')!);
    fireEvent.click(r.getByLabelText('Undo'));
    expect(cards(r.container)).toBe(2);
    expect(onChange.mock.calls.at(-1)![0].sentencesSplit).toBe(true);
  });
});

describe('the marker is stored with the video', () => {
  test('survives flatten / assemble and shows up as a patch only when it changes', () => {
    const v: Video = { ...twoSentences(true), sections: [] };
    const doc = { fileId: 'f', name: 'n', videos: [v], orphans: [], updatedAt: 0 };
    const flat = flattenDoc(doc, {});
    expect(flat.videos[0].sentencesSplit).toBe(true);
    expect(assembleDoc('f', 'n', flat.videos, flat.rows).doc.videos[0].sentencesSplit).toBe(true);
    const unmarked = flattenDoc({ ...doc, videos: [{ ...v, sentencesSplit: undefined }] }, {});
    expect(diffVideos(unmarked.videos, flat.videos).updates[0].patch).toEqual({ sentencesSplit: true });
    expect(diffVideos(flat.videos, unmarked.videos).updates[0].patch).toEqual({ sentencesSplit: false });
    expect(diffVideos(flat.videos, flat.videos).updates).toEqual([]);
  });
});
