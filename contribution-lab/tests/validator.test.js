const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const validator = require('../validator.js');

function roomWith(openCells = []) {
  const size = validator.DEFAULT_SIZE;
  const middle = Math.floor(size / 2);
  const tiles = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const border = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      const door = validator.isDoor(x, y, size);
      const extraOpen = openCells.some(([openX, openY]) => openX === x && openY === y);
      tiles.push(border && !door && !extraOpen ? '#' : ' ');
    }
  }
  return { tiles };
}

test('accepts connected room with four doors and a closed border', () => {
  assert.deepEqual(validator.validateRoom(roomWith()), []);
});

test('rejects missing tiles and wrong dimensions', () => {
  assert.match(validator.validateRoom({}).join(' '), /tiles/);
  assert.match(validator.validateRoom({ tiles: [' '] }).join(' '), /225/);
});

test('reports missing doorway and open non-door border', () => {
  const room = roomWith();
  room.tiles[7] = '#';
  room.tiles[0] = ' ';
  const errors = validator.validateRoom(room);
  assert.ok(errors.some((error) => error.includes('Falta una puerta')));
  assert.ok(errors.some((error) => error.includes('La orilla')));
});

test('rejects unknown tile symbols', () => {
  const room = roomWith();
  room.tiles[112] = '.';
  assert.match(validator.validateRoom(room).join(' '), /Carácter inválido/);
});

test('rejects disconnected floor islands', () => {
  const room = roomWith([[7, 7]]);
  room.tiles[7 * 15 + 6] = '#';
  room.tiles[7 * 15 + 8] = '#';
  room.tiles[6 * 15 + 7] = '#';
  room.tiles[8 * 15 + 7] = '#';
  assert.match(validator.validateRoom(room).join(' '), /áreas caminables separadas/);
});

test('accepts a raw room and validates rooms plus boss rooms', () => {
  const result = validator.validateDocument(roomWith());
  assert.equal(result.total, 1);
  assert.equal(result.validCount, 1);
  assert.equal(result.invalidCount, 0);
});

test('matches repository duplicate key (transpose) and compares groups separately', () => {
  const first = roomWith();
  const transposed = { tiles: Array(225).fill('#') };
  for (let y = 0; y < 15; y += 1) {
    for (let x = 0; x < 15; x += 1) {
      const wall = first.tiles[y * 15 + x] === '#';
      transposed.tiles[x * 15 + y] = wall ? '#' : ' ';
    }
  }
  const result = validator.validateDocument({ rooms: [first, transposed], bossRooms: [roomWith()] });
  assert.equal(result.total, 3);
  assert.equal(result.validCount, 2);
  assert.equal(result.invalidCount, 1);
  assert.match(result.results[1].errors.join(' '), /duplica al cuarto 1/);
  assert.equal(result.results[1].duplicateOf.index, 0);
  assert.equal(result.results[2].valid, true);
});

test('rejects malformed group types before calling the room validator', () => {
  assert.throws(() => validator.validateDocument({ rooms: {}, bossRooms: [] }), /rooms.*arreglo/);
});

test('validates the bundled real-room sample used by the example button', () => {
  const samplePath = path.join(__dirname, '..', 'sample.json');
  const sample = JSON.parse(fs.readFileSync(samplePath, 'utf8'));
  const report = validator.validateDocument(sample);
  assert.equal(report.total, 4);
  assert.equal(report.validCount, 4);
  assert.equal(report.invalidCount, 0);
});

test('rejects unexpected document and empty dungeon', () => {
  assert.throws(() => validator.validateDocument({ other: true }), /debe ser un cuarto/);
  assert.throws(() => validator.validateDocument({ rooms: [], bossRooms: [] }), /No hay cuartos/);
});
