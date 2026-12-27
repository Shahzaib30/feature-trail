// Runs inside the lesson panel. It tells the extension what was clicked or pressed; the extension
// answers by replacing the whole page, so the scroll position and focus are carried over here.
(() => {
  const vscode = acquireVsCodeApi();
  const STEP = 'button.step[data-index]';

  // The feature's name is the title. A different feature starts at the top.
  const save = () =>
    vscode.setState({
      title: document.title,
      scroll: window.scrollY,
      stepFocused: document.activeElement?.matches(STEP) ?? false,
    });

  const post = (message) => {
    save();
    vscode.postMessage(message);
  };

  const saved = vscode.getState();
  if (saved?.title === document.title) {
    window.scrollTo(0, saved.scroll);
    const focusStep = () => document.querySelector(`${STEP}.current`)?.focus({ preventScroll: true });
    if (saved.stepFocused) {
      // Focusing now would take the focus from the editor if the reader is typing there.
      if (document.hasFocus()) focusStep();
      else window.addEventListener('focus', focusStep, { once: true });
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button?.dataset.action) post({ type: button.dataset.action });
    else if (button?.dataset.index) post({ type: 'select', index: Number(button.dataset.index) });
  });

  document.addEventListener('keydown', (event) => {
    // With a modifier these keys belong to VS Code, for example Alt+Left to go back.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const type = { ArrowLeft: 'prev', ArrowRight: 'next' }[event.key];
    if (!type) return;
    event.preventDefault();
    post({ type });
  });

  // The page is also replaced when a file is saved, with no message from here first.
  let timer;
  window.addEventListener('scroll', () => {
    clearTimeout(timer);
    timer = setTimeout(save, 100);
  });
})();
