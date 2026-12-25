const test = require('node:test');
const assert = require('node:assert/strict');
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

test('detects duplicate room layouts across groups', () => {
  const room = roomWith();
  const result = validator.validateDocument({ rooms: [room], bossRooms: [room] });
  assert.equal(result.validCount, 1);
  assert.equal(result.invalidCount, 1);
  assert.match(result.results[1].errors.join(' '), /duplica/);
});

test('rejects unexpected document and empty dungeon', () => {
  assert.throws(() => validator.validateDocument({ other: true }), /debe ser un cuarto/);
  assert.throws(() => validator.validateDocument({ rooms: [], bossRooms: [] }), /No hay cuartos/);
});
