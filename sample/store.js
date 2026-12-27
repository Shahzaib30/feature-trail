// Keeps the notes in notes.json, next to this file.
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, 'notes.json');

function all() {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function add(text) {
  const notes = all();
  notes.push({ text });
  fs.writeFileSync(file, JSON.stringify(notes, null, 2));
}

module.exports = { all, add };
