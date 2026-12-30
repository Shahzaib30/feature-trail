// Runs inside the lesson panel. It tells the extension what was clicked or pressed; the extension
// answers by replacing the whole page, so the scroll position and focus are carried over here.
(() => {
  const vscode = acquireVsCodeApi();
  const STEP = 'button.step[data-index]';
  // Only the diagram of a long lesson scrolls by itself.
  const flow = document.querySelector('.flow.long');
  const current = flow?.querySelector('.step.current');

  // The step is still to be focused, once the window is.
  let focusPending = false;

  // The feature's name is the title. A different feature starts at the top.
  const save = () =>
    vscode.setState({
      title: document.title,
      scroll: window.scrollY,
      flowScroll: flow?.scrollTop,
      step: current?.dataset.index,
      stepFocused: focusPending || (document.activeElement?.matches(STEP) ?? false),
    });

  const post = (message) => {
    save();
    vscode.postMessage(message);
  };

  // Scrolls the diagram only, never the page, and only when the current step is not all in view.
  const reveal = () => {
    const top = current.offsetTop;
    if (top >= flow.scrollTop && top + current.offsetHeight <= flow.scrollTop + flow.clientHeight) return;
    flow.scrollTop = top - (flow.clientHeight - current.offsetHeight) / 2;
  };

  const saved = vscode.getState();
  const sameFeature = saved?.title === document.title;
  if (flow && current) {
    if (sameFeature) flow.scrollTop = saved.flowScroll ?? 0;
    // On the same step the reader may have scrolled the diagram to look ahead, so it stays there.
    if (!sameFeature || saved.step !== current.dataset.index) reveal();
  }
  if (sameFeature) {
    window.scrollTo(0, saved.scroll);
    const focusStep = () => {
      focusPending = false;
      document.querySelector(`${STEP}.current`)?.focus({ preventScroll: true });
    };
    if (saved.stepFocused) {
      // Focusing now would take the focus from the editor if the reader is typing there.
      if (document.hasFocus()) focusStep();
      else {
        focusPending = true;
        window.addEventListener('focus', focusStep, { once: true });
      }
    }
  }
  // Only now, so that what is saved is the page as restored.
  if (flow && current) save();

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
  const saveSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 100);
  };
  window.addEventListener('scroll', saveSoon);
  flow?.addEventListener('scroll', saveSoon);
})();
