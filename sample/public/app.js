const form = document.querySelector('#add-form');
const input = document.querySelector('#text');
const list = document.querySelector('#list');
const error = document.querySelector('#error');

async function showNotes() {
  const response = await fetch('/notes');
  const notes = await response.json();
  list.replaceChildren(
    ...notes.map((note) => {
      const item = document.createElement('li');
      item.textContent = note.text;
      return item;
    }),
  );
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const response = await fetch('/notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: input.value }),
  });
  if (!response.ok) {
    error.textContent = (await response.json()).error;
    return;
  }
  error.textContent = '';
  input.value = '';
  await showNotes();
});

showNotes();
