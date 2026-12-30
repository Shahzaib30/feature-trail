// media/lesson.js runs in the lesson panel. Here it runs against a page that has only what it uses.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const script = readFileSync(join(__dirname, '..', 'media', 'lesson.js'), 'utf8');

interface State {
  title: string;
  scroll: number;
  flowScroll?: number;
  step?: string;
  stepFocused: boolean;
}

/** Opens a page of the lesson that was open before, as after a change of step or a saved file. */
function open({ long, focused, saved }: { long: boolean; focused: boolean; saved: State }) {
  let state = saved;
  let hasFocus = focused;
  const listeners: Record<string, () => void> = {};
  const document = {
    title: saved.title,
    activeElement: null as { matches: () => boolean } | null,
    hasFocus: () => hasFocus,
    addEventListener: () => {},
    querySelector: (selector: string): unknown => (selector === '.flow.long' ? (long ? flow : null) : current),
  };
  const current = {
    dataset: { index: saved.step },
    offsetTop: 0,
    offsetHeight: 10,
    focus: vi.fn(() => {
      document.activeElement = { matches: () => true };
    }),
  };
  const flow = { scrollTop: 0, clientHeight: 100, querySelector: () => current, addEventListener: () => {} };
  const window = {
    scrollY: 0,
    scrollTo: vi.fn((_x: number, y: number) => {
      window.scrollY = y;
    }),
    addEventListener: (type: string, listener: () => void) => {
      listeners[type] = listener;
    },
  };
  runInNewContext(script, {
    acquireVsCodeApi: () => ({
      getState: () => state,
      setState: (next: State) => {
        state = next;
      },
      postMessage: () => {},
    }),
    document,
    window,
    clearTimeout: () => {},
    setTimeout: (run: () => void) => run(),
  });
  return {
    state: () => state,
    current,
    window,
    scroll: () => listeners['scroll']?.(),
    focusWindow: () => {
      hasFocus = true;
      listeners['focus']?.();
    },
  };
}

describe('media/lesson.js', () => {
  const saved: State = { title: 'Login', scroll: 240, flowScroll: 30, step: '2', stepFocused: true };

  it('saves what it restored, not the state of the page before that', () => {
    const page = open({ long: true, focused: true, saved });
    expect(page.state()).toEqual(saved);
  });

  it('keeps the step focus it still owes while the window is not focused', () => {
    const page = open({ long: true, focused: false, saved });
    expect(page.current.focus).not.toHaveBeenCalled();
    expect(page.state()).toEqual(saved);
    page.scroll();
    expect(page.state().stepFocused).toBe(true);
    page.focusWindow();
    expect(page.current.focus).toHaveBeenCalledTimes(1);
  });

  it('keeps it for a short lesson too, without moving the page further', () => {
    const page = open({ long: false, focused: false, saved: { ...saved, flowScroll: undefined } });
    page.scroll();
    expect(page.state().stepFocused).toBe(true);
    expect(page.window.scrollTo.mock.calls).toEqual([[0, 240]]);
    expect(page.current.focus).not.toHaveBeenCalled();
  });
});
