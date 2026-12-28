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

  function repositoryCompatibleKey(tiles, size = DEFAULT_SIZE) {
    // Match src/ValidateDungeons.ts: its layout is indexed [x][y], then serialized y-first.
    // That makes the dedupe key the transpose of the stored row-major tile array.
    let key = '';
    for (let y = 0; y < size; y += 1) {
      let rowBits = '';
      for (let x = 0; x < size; x += 1) {
        rowBits += tiles[x * size + y] === '#' ? '1' : '0';
      }
      key += String.fromCharCode(parseInt(rowBits, 2));
    }
    return key;
  }

  function validateDungeons(dungeons, size = DEFAULT_SIZE) {
    if (!Array.isArray(dungeons)) throw new Error('La lista de cuartos debe ser un arreglo.');
    const errors = [];
    const seen = new Map();
    dungeons.forEach((dungeon, index) => {
      const roomErrors = validateRoom(dungeon, size);
      let duplicateOf = null;
      if (roomErrors.length === 0) {
        const key = repositoryCompatibleKey(dungeon.tiles, size);
        if (seen.has(key)) {
          duplicateOf = seen.get(key);
          roomErrors.push(`Este cuarto duplica al cuarto ${duplicateOf + 1}.`);
        } else {
          seen.set(key, index);
        }
      }
      if (roomErrors.length) {
        errors.push({ roomNumber: index, message: roomErrors.join(' '), dungeon, duplicateOf });
      }
    });
    return errors;
  }

  function normalizeInput(input) {
    if (input && typeof input === 'object' && !Array.isArray(input) && ('rooms' in input || 'bossRooms' in input)) {
      for (const key of ['rooms', 'bossRooms']) {
        if (key in input && !Array.isArray(input[key])) {
          throw new Error(`"${key}" debe ser un arreglo.`);
        }
      }
      return {
        rooms: input.rooms || [],
        bossRooms: input.bossRooms || [],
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

    for (const groupName of ['rooms', 'bossRooms']) {
      const group = groups[groupName];
      const issues = new Map(validateDungeons(group, size).map((issue) => [issue.roomNumber, issue]));
      group.forEach((room, index) => {
        const issue = issues.get(index);
        const errors = issue ? [issue.message] : [];
        const duplicateOf = issue && Number.isInteger(issue.duplicateOf)
          ? { group: groupName, index: issue.duplicateOf }
          : null;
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

  function compareAgainstCatalog(input, catalog, size = DEFAULT_SIZE) {
    const report = validateDocument(input, size);
    if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) {
      throw new Error('El catálogo descargado no tiene una estructura válida.');
    }
    const catalogEntries = new Map();
    const catalogKeys = new Map();
    for (const groupName of ['rooms', 'bossRooms']) {
      if (!Array.isArray(catalog[groupName])) {
        throw new Error(`El catálogo no incluye la lista "${groupName}".`);
      }
      const keys = new Map();
      const entries = [];
      catalog[groupName].forEach((room, index) => {
        if (validateRoom(room, size).length === 0) {
          const key = repositoryCompatibleKey(room.tiles, size);
          if (!keys.has(key)) {
            keys.set(key, index);
            entries.push({ key, index, tiles: room.tiles });
          }
        }
      });
      catalogKeys.set(groupName, keys);
      catalogEntries.set(groupName, entries);
    }

    let catalogDuplicateCount = 0;
    for (const result of report.results) {
      if (!result.valid) continue;
      const key = repositoryCompatibleKey(result.room.tiles, size);
      const groupEntries = catalogEntries.get(result.group);
      const matches = [];
      for (const entry of groupEntries) {
        let differentTiles = 0;
        for (let tile = 0; tile < size * size; tile += 1) {
          if (entry.tiles[tile] !== result.room.tiles[tile]) differentTiles += 1;
        }
        matches.push({ index: entry.index, differentTiles, similarityPercent: Math.round(((size * size - differentTiles) / (size * size)) * 1000) / 10 });
      }
      matches.sort((left, right) => left.differentTiles - right.differentTiles || left.index - right.index);
      result.catalogSimilar = matches.slice(0, 3);

      const matchIndex = catalogKeys.get(result.group).get(key);
      if (matchIndex === undefined) continue;
      result.valid = false;
      result.catalogDuplicateOf = { group: result.group, index: matchIndex };
      result.errors.push(`Este diseño ya aparece en el catálogo de ${result.group === 'rooms' ? 'cuartos' : 'cuartos de jefe'} del repositorio (entrada ${matchIndex + 1}).`);
      catalogDuplicateCount += 1;
    }
    report.validCount = report.results.filter((result) => result.valid).length;
    report.invalidCount = report.results.length - report.validCount;
    report.catalogChecked = true;
    report.catalogDuplicateCount = catalogDuplicateCount;
    return report;
  }

  function buildDungeonReviewMarkdown(report, mode = 'validación local') {
    if (!report || !Array.isArray(report.results)) throw new Error('No hay un reporte de dungeon válido para exportar.');
    const lines = [
      '# Reporte de revisión de dungeon',
      '',
      `- Modo: ${String(mode).replace(/[\r\n]/g, ' ')}`,
      `- Resultado: ${report.invalidCount === 0 ? 'sin problemas detectados' : `${report.invalidCount} cuarto(s) con observaciones`}`,
      `- Cuartos revisados: ${report.total}`,
      `- Cuartos válidos: ${report.validCount}`,
      `- Cuartos con observaciones: ${report.invalidCount}`,
    ];
    if (report.catalogChecked) lines.push(`- Coincidencias exactas con catálogo: ${report.catalogDuplicateCount}`);
    lines.push('', '> Este reporte resume resultados locales. No contiene el JSON ni sustituye la validación de GitHub Actions.', '');
    for (const result of report.results) {
      const label = `${result.group === 'rooms' ? 'Cuarto' : 'Cuarto de jefe'} ${result.index + 1}`;
      lines.push(`## ${label} — ${result.valid ? 'Válido' : 'Revisar'}`);
      if (result.errors.length) {
        for (const issue of result.errors) lines.push(`- Observación: ${String(issue).replace(/[\r\n]/g, ' ')}`);
      } else {
        lines.push('- Sin observaciones locales.');
      }
      if (Array.isArray(result.catalogSimilar) && result.catalogSimilar.length) {
        lines.push('- Diseños más cercanos (referencia; no bloqueante):');
        for (const match of result.catalogSimilar) {
          const groupName = result.group === 'rooms' ? 'Cuarto' : 'Cuarto de jefe';
          lines.push(`  - ${groupName} ${match.index + 1}: ${match.similarityPercent}% parecido; ${match.differentTiles} tiles distintos.`);
        }
      }
      lines.push('');
    }
    return `${lines.join('\n').trim()}\n`;
  }


  function validateLoreNote(content, filename) {
    const errors = [];
    const warnings = [];
    const name = String(filename || '').trim();
    const text = String(content || '').replace(/\r\n?/g, '\n');
    if (!name || name === '.' || name === '..' || /[\\/\\\\\u0000-\u001f]/.test(name) || !/\.md$/i.test(name)) {
      errors.push('Usa un nombre de archivo Markdown (.md) sin carpetas ni caracteres de control.');
    }
    if (name && /[<>:"|?*]/.test(name)) {
      errors.push('Quita los caracteres que no son válidos en nombres de archivo: < > : " | ? *.');
    }
    if (!text.trim()) errors.push('La nota está vacía.');
    if (text.length > 100000) errors.push('La nota supera el límite de 100,000 caracteres.');
    if (text.includes('\u0000')) errors.push('La nota contiene un carácter nulo que no se puede guardar como texto normal.');
    if (!text.endsWith('\n') && text.trim()) warnings.push('Agrega un salto de línea al final del archivo.');
    return { errors, warnings, normalizedText: text };
  }

  function buildLoreRepositoryPath(destination, filename) {
    const allowedDestinations = new Set([
      'contribution/mobile/en/dungeon-lore/',
      'contribution/mobile/es/dungeon-lore/',
      'contribution/item/community-lore/',
    ]);
    const report = validateLoreNote('path-check\n', filename);
    if (report.errors.length) throw new Error(report.errors[0]);
    if (!allowedDestinations.has(destination)) throw new Error('Elige una carpeta de contribución disponible.');
    return `${destination}${String(filename).trim()}`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char]);
  }

  function renderInlineMarkdown(value) {
    let text = escapeHtml(value);
    const code = [];
    text = text.replace(/`([^`]+)`/g, (_, match) => {
      const token = `\u0001${code.length}\u0001`;
      code.push(`<code>${match}</code>`);
      return token;
    });
    text = text.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, (_, label, url) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    text = text.replace(/\u0001(\d+)\u0001/g, (_, index) => code[Number(index)] || '');
    return text;
  }

  function renderLorePreview(markdown) {
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let paragraph = [];
    let list = [];
    const flushParagraph = () => {
      if (paragraph.length) blocks.push(`<p>${paragraph.map(renderInlineMarkdown).join('<br>')}</p>`);
      paragraph = [];
    };
    const flushList = () => {
      if (list.length) blocks.push(`<ul>${list.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join('')}</ul>`);
      list = [];
    };
    for (const line of lines) {
      const trimmed = line.trim();
      const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
      const bullet = /^[-*+]\s+(.+)$/.exec(trimmed);
      const quote = /^>\s?(.*)$/.exec(trimmed);
      if (!trimmed) { flushParagraph(); flushList(); continue; }
      if (heading) {
        flushParagraph(); flushList();
        const level = heading[1].length;
        blocks.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      } else if (bullet) {
        flushParagraph(); list.push(bullet[1]);
      } else if (quote) {
        flushParagraph(); flushList();
        blocks.push(`<blockquote>${renderInlineMarkdown(quote[1])}</blockquote>`);
      } else if (/^---+$/.test(trimmed)) {
        flushParagraph(); flushList(); blocks.push('<hr>');
      } else {
        flushList(); paragraph.push(line);
      }
    }
    flushParagraph(); flushList();
    return blocks.join('');
  }

  function extractTutorialStructure(markdown) {
    const text = String(markdown || '').replace(/\r\n?/g, '\n');
    const headings = [];
    const images = [];
    for (const line of text.split('\n')) {
      const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
      if (heading) headings.push({ level: heading[1].length, text: heading[2].trim() });
      const imagePattern = /!\[[^\]]*\]\(([^)]+)\)/g;
      let match;
      while ((match = imagePattern.exec(line))) images.push(match[1].trim());
    }
    return { headings, images };
  }

  function compareTutorialStructure(sourceMarkdown, translatedMarkdown) {
    const source = extractTutorialStructure(sourceMarkdown);
    const translation = extractTutorialStructure(translatedMarkdown);
    const issues = [];
    if (!String(sourceMarkdown || '').trim()) issues.push({ message: 'Falta el tutorial base en inglés.' });
    if (!String(translatedMarkdown || '').trim()) issues.push({ message: 'Falta el tutorial traducido.' });
    if (source.headings.length !== translation.headings.length) {
      issues.push({ message: `La cantidad de encabezados difiere (${source.headings.length} en inglés, ${translation.headings.length} en la traducción).` });
    }
    const commonHeadings = Math.min(source.headings.length, translation.headings.length);
    for (let index = 0; index < commonHeadings; index += 1) {
      if (source.headings[index].level !== translation.headings[index].level) {
        issues.push({ message: `El encabezado ${index + 1} usa nivel H${source.headings[index].level} en inglés y H${translation.headings[index].level} en la traducción.` });
      }
    }
    if (source.images.length !== translation.images.length) {
      issues.push({ message: `La cantidad de imágenes difiere (${source.images.length} en inglés, ${translation.images.length} en la traducción).` });
    }
    return {
      headings: { sourceCount: source.headings.length, translationCount: translation.headings.length },
      images: { sourceCount: source.images.length, translationCount: translation.images.length },
      issues,
      summaryCount: issues.length,
    };
  }

  function extractPlaceholders(value) {
    return [...String(value || '').matchAll(/\$\{([^}]+)\}/g)].map((match) => match[1]).sort();
  }

  function compareLanguageJson(sourceText, translatedText) {
    let source; let translated;
    try { source = JSON.parse(String(sourceText || '')); }
    catch (error) { return { checkedPaths: 0, issues: [{ type: 'error', path: 'English', message: `JSON inválido: ${error.message}` }] }; }
    try { translated = JSON.parse(String(translatedText || '')); }
    catch (error) { return { checkedPaths: 0, issues: [{ type: 'error', path: 'Traducción', message: `JSON inválido: ${error.message}` }] }; }
    if (!source || typeof source !== 'object' || Array.isArray(source) || !translated || typeof translated !== 'object' || Array.isArray(translated))
      return { checkedPaths: 0, issues: [{ type: 'error', path: '/', message: 'Ambos archivos deben contener un objeto JSON en la raíz.' }] };
    const issues = []; let checkedPaths = 0;
    function countEntries(node) {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return 0;
      if ('eng' in node || 'trans' in node) return 1;
      return Object.values(node).reduce((total, child) => total + countEntries(child), 0);
    }
    function walk(base, local, path) {
      if (base && typeof base === 'object' && !Array.isArray(base) && ('eng' in base || 'trans' in base)) {
        checkedPaths += 1;
        if (!local || typeof local !== 'object' || Array.isArray(local)) { issues.push({ type: 'error', path, message: 'Falta esta entrada de traducción o su estructura no coincide.' }); return; }
        if (typeof base.eng === 'string') {
          if (typeof local.eng !== 'string') issues.push({ type: 'error', path, message: 'Falta el campo eng de referencia.' });
          else if (local.eng !== base.eng) issues.push({ type: 'error', path, message: 'El campo eng difiere del inglés base; las guías indican editar solo trans.' });
          if (typeof local.trans !== 'string') issues.push({ type: 'error', path, message: 'El campo trans falta o no es texto.' });
          else if (!local.trans.trim()) issues.push({ type: 'warning', path, message: 'La traducción está vacía; confirma si es intencional.' });
          if (JSON.stringify(local.vars || []) !== JSON.stringify(base.vars || [])) issues.push({ type: 'error', path, message: 'El campo vars difiere de la referencia inglesa.' });
          if (typeof local.trans === 'string') {
            const expected = extractPlaceholders(base.eng); const actual = extractPlaceholders(local.trans);
            if (JSON.stringify(actual) !== JSON.stringify(expected)) issues.push({ type: 'warning', path, message: `Revisa placeholders: encontrados ${actual.length ? actual.join(', ') : '(ninguno)'}; esperados ${expected.length ? expected.join(', ') : '(ninguno)'}.` });
          }
          return;
        }
        if (Array.isArray(base.eng)) {
          if (!Array.isArray(local.eng)) issues.push({ type: 'error', path, message: 'eng debe conservar el arreglo inglés.' });
          else if (JSON.stringify(local.eng) !== JSON.stringify(base.eng)) issues.push({ type: 'error', path, message: 'El arreglo eng difiere de la referencia inglesa.' });
          if (!Array.isArray(local.trans)) issues.push({ type: 'error', path, message: 'trans debe ser un arreglo, como en la estructura inglesa.' });
          else {
            if (local.trans.length !== base.eng.length) issues.push({ type: 'warning', path, message: `La cantidad de textos difiere (${base.eng.length} en inglés, ${local.trans.length} en traducción); revisa si es intencional.` });
            local.trans.forEach((value, index) => {
              if (typeof value !== 'string') issues.push({ type: 'error', path: `${path}/trans/${index}`, message: 'La traducción debe ser texto.' });
              else if (!value.trim()) issues.push({ type: 'warning', path: `${path}/trans/${index}`, message: 'La traducción está vacía; confirma si es intencional.' });
            });
          }
          return;
        }
        issues.push({ type: 'error', path, message: 'eng debe ser texto o un arreglo.' }); return;
      }
      if (!base || typeof base !== 'object' || Array.isArray(base)) return;
      for (const key of Object.keys(base)) {
        const childPath = `${path}/${key}`;
        if (!local || typeof local !== 'object' || Array.isArray(local) || !(key in local)) { checkedPaths += countEntries(base[key]); issues.push({ type: 'error', path: childPath, message: 'Falta esta clave en el JSON traducido.' }); continue; }
        walk(base[key], local[key], childPath);
      }
    }
    walk(source, translated, '');
    function findExtra(base, local, path) {
      if (!base || typeof base !== 'object' || Array.isArray(base) || ('eng' in base || 'trans' in base) || !local || typeof local !== 'object' || Array.isArray(local)) return;
      for (const key of Object.keys(local)) {
        if (!(key in base)) issues.push({ type: 'warning', path: `${path}/${key}`, message: 'La clave no existe en el inglés base; confirma que comparas la misma versión.' });
        else findExtra(base[key], local[key], `${path}/${key}`);
      }
    }
    findExtra(source, translated, '');
    if (!checkedPaths && !issues.length) issues.push({ type: 'warning', path: '/', message: 'No se encontraron entradas eng/trans para comparar.' });
    return { checkedPaths, issues };
  }

  function validateTips(content) {
    const text = String(content || '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const seen = new Map();
    const warnings = [];
    const errors = [];
    let tipCount = 0;
    let commentCount = 0;
    for (let index = 0; index < lines.length; index += 1) {
      const raw = lines[index];
      const trimmed = raw.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('//')) { commentCount += 1; continue; }
      tipCount += 1;
      const lineNumber = index + 1;
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(raw)) {
        errors.push({ line: lineNumber, message: 'La línea contiene caracteres de control no imprimibles.' });
      }
      if (raw !== trimmed) {
        warnings.push({ line: lineNumber, message: 'La línea tiene espacios al inicio o al final; verifica si son intencionales.' });
      }
      const normalized = trimmed.normalize('NFKC').toLocaleLowerCase();
      if (seen.has(normalized)) {
        warnings.push({ line: lineNumber, message: `Parece repetida de la línea ${seen.get(normalized)}.` });
      } else {
        seen.set(normalized, lineNumber);
      }
      const opens = (raw.match(/\[/g) || []).length;
      const closes = (raw.match(/\]/g) || []).length;
      if (opens !== closes) {
        warnings.push({ line: lineNumber, message: 'Los corchetes no están balanceados; revisa si falta una etiqueta de ubicación.' });
      }
    }
    if (tipCount === 0) errors.push({ line: 1, message: 'No hay consejos; agrega una línea de texto por cada tip.' });
    return { tipCount, commentCount, errors, warnings };
  }

  return { DEFAULT_SIZE, doorCoordinates, isDoor, validateRoom, validateDungeons, normalizeInput, validateDocument, compareAgainstCatalog, buildDungeonReviewMarkdown, validateLoreNote, buildLoreRepositoryPath, renderLorePreview, validateTips, extractTutorialStructure, compareTutorialStructure, compareLanguageJson };
});
