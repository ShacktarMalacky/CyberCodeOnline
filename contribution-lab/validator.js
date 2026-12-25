(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CCOLabValidator = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_SIZE = 15;
  const ALLOWED_TILES = new Set([' ', '#']);

  function doorCoordinates(size) {
    const middle = Math.floor(size / 2);
    return [
      [0, middle],
      [middle, 0],
      [size - 1, middle],
      [middle, size - 1],
    ];
  }

  function isDoor(x, y, size) {
    const middle = Math.floor(size / 2);
    return (x === 0 && y === middle) ||
      (x === size - 1 && y === middle) ||
      (y === 0 && x === middle) ||
      (y === size - 1 && x === middle);
  }

  function validateRoom(room, size = DEFAULT_SIZE) {
    const errors = [];
    if (!room || typeof room !== 'object' || !Array.isArray(room.tiles)) {
      return ['No se encontró un arreglo "tiles" en este cuarto.'];
    }

    const tiles = room.tiles;
    if (tiles.length !== size * size) {
      errors.push(`El cuarto tiene ${tiles.length} tiles; debe tener ${size * size} (${size} × ${size}).`);
    }

    const inspectLength = Math.min(tiles.length, size * size);
    for (let index = 0; index < inspectLength; index += 1) {
      const tile = tiles[index];
      const x = index % size;
      const y = Math.floor(index / size);
      if (typeof tile !== 'string' || !ALLOWED_TILES.has(tile)) {
        errors.push(`Carácter inválido en (fila ${y + 1}, columna ${x + 1}): se permite espacio o "#".`);
        continue;
      }
      const onBorder = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      if (onBorder && !isDoor(x, y, size) && tile !== '#') {
        errors.push(`La orilla debe estar cerrada en (fila ${y + 1}, columna ${x + 1}).`);
      }
      if (isDoor(x, y, size) && tile === '#') {
        errors.push(`Falta una puerta abierta en (fila ${y + 1}, columna ${x + 1}).`);
      }
    }

    if (tiles.length !== size * size || tiles.some((tile) => typeof tile !== 'string' || !ALLOWED_TILES.has(tile))) {
      return errors;
    }

    const passable = new Set();
    for (let index = 0; index < tiles.length; index += 1) {
      const x = index % size;
      const y = Math.floor(index / size);
      if (tiles[index] === ' ' || isDoor(x, y, size)) passable.add(index);
    }

    const start = doorCoordinates(size)[0];
    const startIndex = start[1] * size + start[0];
    const visited = new Set([startIndex]);
    const queue = [startIndex];
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const index = queue[cursor];
      const x = index % size;
      const y = Math.floor(index / size);
      const neighbors = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const next = ny * size + nx;
        if (passable.has(next) && !visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    const unreachableDoor = doorCoordinates(size).find(([x, y]) => !visited.has(y * size + x));
    if (unreachableDoor) {
      errors.push('No todas las puertas están conectadas entre sí.');
    }
    const unreachableFloor = [...passable].find((index) => {
      const x = index % size;
      const y = Math.floor(index / size);
      return !isDoor(x, y, size) && !visited.has(index);
    });
    if (unreachableFloor !== undefined) {
      errors.push('Hay áreas caminables separadas del resto del cuarto.');
    }

    return [...new Set(errors)];
  }

  function normalizeInput(input) {
    if (input && typeof input === 'object' && !Array.isArray(input) && ('rooms' in input || 'bossRooms' in input)) {
      return {
        rooms: Array.isArray(input.rooms) ? input.rooms : [],
        bossRooms: Array.isArray(input.bossRooms) ? input.bossRooms : [],
      };
    }
    if (input && typeof input === 'object' && !Array.isArray(input) && 'tiles' in input) {
      return { rooms: [input], bossRooms: [] };
    }
    throw new Error('El JSON debe ser un cuarto con "tiles" o incluir "rooms" y/o "bossRooms".');
  }

  function validateDocument(input, size = DEFAULT_SIZE) {
    const groups = normalizeInput(input);
    const results = [];
    const seen = new Map();

    for (const groupName of ['rooms', 'bossRooms']) {
      groups[groupName].forEach((room, index) => {
        const errors = validateRoom(room, size);
        let duplicateOf = null;
        if (errors.length === 0) {
          const key = room.tiles.join('');
          if (seen.has(key)) {
            duplicateOf = seen.get(key);
            errors.push(`Este cuarto duplica a ${duplicateOf.group === 'rooms' ? 'cuartos' : 'jefes'}, cuarto ${duplicateOf.index + 1}.`);
          } else {
            seen.set(key, { group: groupName, index });
          }
        }
        results.push({ group: groupName, index, room, errors, valid: errors.length === 0, duplicateOf });
      });
    }

    if (results.length === 0) throw new Error('No hay cuartos en "rooms" ni en "bossRooms" para validar.');
    return {
      results,
      total: results.length,
      validCount: results.filter((result) => result.valid).length,
      invalidCount: results.filter((result) => !result.valid).length,
    };
  }

  return { DEFAULT_SIZE, doorCoordinates, isDoor, validateRoom, normalizeInput, validateDocument };
});
