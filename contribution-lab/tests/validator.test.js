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

test('detects the bundled sample rooms when comparing with the same repository data', () => {
  const sample = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sample.json'), 'utf8'));
  const report = validator.compareAgainstCatalog(sample, sample);
  assert.equal(report.total, 4);
  assert.equal(report.catalogDuplicateCount, 4);
  assert.equal(report.validCount, 0);
  assert.deepEqual(report.results.map((result) => result.catalogDuplicateOf.index), [0, 1, 2, 0]);
});

test('ranks closest layouts with exact tile distance as a non-blocking hint', () => {
  const closest = roomWith();
  closest.tiles[7 * 15 + 7] = '#';
  const farther = roomWith();
  farther.tiles[7 * 15 + 7] = '#';
  farther.tiles[7 * 15 + 6] = '#';
  farther.tiles[7 * 15 + 8] = '#';
  const report = validator.compareAgainstCatalog(
    { rooms: [closest], bossRooms: [] },
    { rooms: [farther, roomWith()], bossRooms: [] },
  );
  assert.equal(report.catalogDuplicateCount, 0);
  assert.equal(report.results[0].valid, true);
  assert.equal(report.results[0].catalogSimilar[0].index, 1);
  assert.equal(report.results[0].catalogSimilar[0].differentTiles, 1);
  assert.equal(report.results[0].catalogSimilar[0].similarityPercent, 99.6);
  assert.equal(report.results[0].catalogSimilar.length, 2);
});

test('keeps catalog similarity matches within their own group', () => {
  const room = roomWith();
  const boss = roomWith([[7, 7]]);
  boss.tiles[7 * 15 + 7] = '#';
  const report = validator.compareAgainstCatalog(
    { rooms: [room], bossRooms: [] },
    { rooms: [], bossRooms: [boss] },
  );
  assert.equal(report.results[0].catalogSimilar.length, 0);
});

test('finds matches against the repository catalog within the same room group', () => {
  const submittedRoom = roomWith();
  const catalogRoom = roomWith();
  const catalog = { rooms: [catalogRoom], bossRooms: [roomWith()] };
  const report = validator.compareAgainstCatalog({ rooms: [submittedRoom], bossRooms: [] }, catalog);
  assert.equal(report.catalogChecked, true);
  assert.equal(report.catalogDuplicateCount, 1);
  assert.equal(report.validCount, 0);
  assert.equal(report.results[0].catalogDuplicateOf.group, 'rooms');
  assert.equal(report.results[0].catalogDuplicateOf.index, 0);
  assert.match(report.results[0].errors.join(' '), /ya aparece en el catálogo/);
});

test('does not confuse room catalog matches with boss room matches', () => {
  const room = roomWith();
  const report = validator.compareAgainstCatalog(
    { rooms: [room], bossRooms: [] },
    { rooms: [], bossRooms: [roomWith()] },
  );
  assert.equal(report.catalogDuplicateCount, 0);
  assert.equal(report.results[0].valid, true);
});

test('rejects a malformed repository catalog before reporting comparison results', () => {
  assert.throws(
    () => validator.compareAgainstCatalog({ rooms: [roomWith()] }, { rooms: [] }),
    /bossRooms/,
  );
});

test('rejects unexpected document and empty dungeon', () => {
  assert.throws(() => validator.validateDocument({ other: true }), /debe ser un cuarto/);
  assert.throws(() => validator.validateDocument({ rooms: [], bossRooms: [] }), /No hay cuartos/);
});

test('builds a Markdown review report with findings and similarity hints but no submitted JSON', () => {
  const room = roomWith();
  const report = validator.compareAgainstCatalog(
    { rooms: [room], bossRooms: [] },
    { rooms: [roomWith()], bossRooms: [] },
  );
  const markdown = validator.buildDungeonReviewMarkdown(report, 'comparación con catálogo');
  assert.match(markdown, /# Reporte de revisión de dungeon/);
  assert.match(markdown, /Coincidencias exactas con catálogo: 1/);
  assert.match(markdown, /Cuarto 1 — Revisar/);
  assert.match(markdown, /Diseños más cercanos/);
  assert.match(markdown, /ni sustituye la validación de GitHub Actions/);
  assert.doesNotMatch(markdown, /"tiles"\s*:|"rooms"\s*:/);
  assert.equal(markdown.includes(JSON.stringify(room.tiles)), false);
  assert.ok(markdown.endsWith('\n'));
});

test('escapes line breaks in report metadata and rejects missing report data', () => {
  const markdown = validator.buildDungeonReviewMarkdown(
    { total: 0, validCount: 0, invalidCount: 0, results: [] },
    'modo\n# injected',
  );
  assert.match(markdown, /- Modo: modo # injected/);
  assert.throws(() => validator.buildDungeonReviewMarkdown(null), /reporte de dungeon válido/);
});

test('accepts a lore note with repository-style filename', () => {
  const report = validator.validateLoreNote('# A note\n\nText.\n', 'a-note.md');
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
});

test('accepts repository-style uppercase and spaced filenames, warns on missing final newline', () => {
  const report = validator.validateLoreNote('Text', 'A Broken Toy.MD');
  assert.deepEqual(report.errors, []);
  assert.equal(report.warnings.length, 1);
  assert.match(report.warnings[0], /salto de línea/);
});

test('rejects unsafe lore paths and unsupported filename characters', () => {
  for (const filename of ['../secret.md', 'folder/note.md', 'note?.md', '']) {
    assert.ok(validator.validateLoreNote('Text\n', filename).errors.length > 0, filename);
  }
});

test('builds repository paths only for known destinations and safe filenames', () => {
  assert.equal(
    validator.buildLoreRepositoryPath('contribution/mobile/es/dungeon-lore/', 'A Broken Toy.MD'),
    'contribution/mobile/es/dungeon-lore/A Broken Toy.MD',
  );
  assert.throws(() => validator.buildLoreRepositoryPath('../../', 'note.md'), /carpeta/);
  assert.throws(() => validator.buildLoreRepositoryPath('contribution/mobile/en/dungeon-lore/', '../note.md'), /sin carpetas/);
});

test('rejects empty and oversized lore content', () => {
  assert.ok(validator.validateLoreNote('  ', 'note.md').errors.some((error) => /vacía/.test(error)));
  assert.ok(validator.validateLoreNote('x'.repeat(100001), 'note.md').errors.some((error) => /100,000/.test(error)));
});

test('renders supported Markdown and escapes raw HTML', () => {
  const html = validator.renderLorePreview('# Title\n\n**bold** and [safe](https://example.com)\n\n<script>alert(1)</script>');
  assert.match(html, /<h1>Title<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('compares tutorial heading levels and image counts without comparing translated text', () => {
  const report = validator.compareTutorialStructure(
    '## Dungeons\n![Dungeon](/resources/dungeon.png)\n### Joining',
    '## Mazmorras\n## Unirse',
  );
  assert.deepEqual(report.headings, { sourceCount: 2, translationCount: 2 });
  assert.deepEqual(report.images, { sourceCount: 1, translationCount: 0 });
  assert.ok(report.issues.some((issue) => /nivel H3 en inglés y H2 en la traducción/.test(issue.message)));
  assert.ok(report.issues.some((issue) => /cantidad de imágenes difiere/.test(issue.message)));
});

test('allows different translated heading text and reports missing tutorial inputs', () => {
  const good = validator.compareTutorialStructure('## Dungeons\n### Joining', '## Mazmorras\n### Unirse');
  assert.equal(good.issues.length, 0);
  const missing = validator.compareTutorialStructure('', '## Mazmorras');
  assert.ok(missing.issues.some((issue) => /Falta el tutorial base/.test(issue.message)));
  assert.ok(missing.issues.some((issue) => /cantidad de encabezados difiere/.test(issue.message)));
});

test('compares real English and Spanish dungeon tutorials as non-blocking hints', () => {
  const en = fs.readFileSync(path.join(__dirname, 'fixtures', 'tutorial-en-dungeon.md'), 'utf8');
  const es = fs.readFileSync(path.join(__dirname, 'fixtures', 'tutorial-es-dungeon.md'), 'utf8');
  const report = validator.compareTutorialStructure(en, es);
  assert.deepEqual(report.headings, { sourceCount: 10, translationCount: 8 });
  assert.deepEqual(report.images, { sourceCount: 13, translationCount: 12 });
  assert.ok(report.issues.length > 0);
});

test('validates mobile tips lines, comments, blanks and counts', () => {
  const report = validator.validateTips('// header\n\nFirst tip\nSecond tip\n');
  assert.equal(report.tipCount, 2);
  assert.equal(report.commentCount, 1);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
});

test('reports duplicated tips, surrounding spaces and unbalanced location brackets as warnings', () => {
  const report = validator.validateTips(' One tip \none TIP\nFind [the market\n');
  assert.equal(report.tipCount, 3);
  assert.ok(report.warnings.some((issue) => /espacios/.test(issue.message) && issue.line === 1));
  assert.ok(report.warnings.some((issue) => /repetida/.test(issue.message) && issue.line === 2));
  assert.ok(report.warnings.some((issue) => /corchetes/.test(issue.message) && issue.line === 3));
  assert.deepEqual(report.errors, []);
});

test('reports empty tips file and non-printable control characters', () => {
  assert.match(validator.validateTips(' // only a comment\n\n').errors[0].message, /No hay consejos/);
  const report = validator.validateTips('tip\u0001text');
  assert.ok(report.errors.some((issue) => /control/.test(issue.message) && issue.line === 1));
});

test('compares locale JSON and detects missing keys, changed references and placeholders', () => {
  const source={ui:{greeting:{eng:'Hello ${name}',trans:'Hello ${name}',vars:['name']},simple:{eng:'OK',trans:'OK'}}};
  const local={ui:{greeting:{eng:'Hello ${other}',trans:'Hola ${other}',vars:['other']}}};
  const report=validator.compareLanguageJson(JSON.stringify(source),JSON.stringify(local));
  assert.equal(report.checkedPaths,2);
  assert.ok(report.issues.some(item=>item.path==='/ui/simple'&&/Falta/.test(item.message)));
  assert.ok(report.issues.some(item=>item.path==='/ui/greeting'&&/campo eng difiere/.test(item.message)));
  assert.ok(report.issues.some(item=>item.path==='/ui/greeting'&&/campo vars difiere/.test(item.message)));
  assert.equal(report.issues.find(item=>/Revisa placeholders/.test(item.message)).type,'warning');
});

test('warns on extra locale keys and list length differences without blocking',()=>{
  const source={list:{eng:['one','two'],trans:['one','two']},title:{eng:'Title',trans:'Title'}};
  const local={list:{eng:['one','two'],trans:['uno']},title:{eng:'Title',trans:'Título'},extra:{eng:'Extra',trans:'Extra'}};
  const report=validator.compareLanguageJson(JSON.stringify(source),JSON.stringify(local));
  assert.ok(report.issues.some(item=>item.type==='warning'&&/cantidad de textos/.test(item.message)));
  assert.ok(report.issues.some(item=>item.type==='warning'&&item.path==='/extra'));
  assert.equal(report.issues.some(item=>item.path==='/title'),false);
});

test('compares extracted real English and Spanish locale entries',()=>{
  const en=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','lang-en-sample.json'),'utf8'));
  const es=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','lang-es-sample.json'),'utf8'));
  const report=validator.compareLanguageJson(JSON.stringify(en),JSON.stringify(es));
  assert.equal(report.checkedPaths,4);
  assert.equal(report.issues.filter(item=>item.type==='error').length,0);
  assert.ok(report.issues.some(item=>item.type==='warning'&&/placeholders/.test(item.message)));
  assert.ok(report.issues.some(item=>item.type==='warning'&&/cantidad de textos/.test(item.message)));
});

test('reports invalid locale JSON and root shape',()=>{
  assert.equal(validator.compareLanguageJson('{','{}').issues[0].type,'error');
  assert.match(validator.compareLanguageJson('[]','{}').issues[0].message,/objeto JSON/);
});

test('compares extracted real English and Spanish locale entries',()=>{
 const en=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','lang-en-sample.json'),'utf8'));
 const es=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','lang-es-sample.json'),'utf8'));
 const report=validator.compareLanguageJson(JSON.stringify(en),JSON.stringify(es));
 assert.equal(report.checkedPaths,4);
 assert.equal(report.issues.filter(item=>item.type==='error').length,0);
 assert.ok(report.issues.some(item=>item.type==='warning'&&/placeholders/.test(item.message)));
 assert.ok(report.issues.some(item=>item.type==='warning'&&/cantidad de textos/.test(item.message)));
});
