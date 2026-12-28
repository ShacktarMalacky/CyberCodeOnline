(() => {
  'use strict';

  const input = document.querySelector('#json-input');
  const validateButton = document.querySelector('#validate-button');
  const clearButton = document.querySelector('#clear-button');
  const exampleButton = document.querySelector('#load-example');
  const fileInput = document.querySelector('#file-input');
  const emptyState = document.querySelector('#empty-state');
  const errorState = document.querySelector('#error-state');
  const summary = document.querySelector('#summary');
  const roomResults = document.querySelector('#room-results');
  const resultHint = document.querySelector('#result-hint');
  const charCount = document.querySelector('#char-count');
  const catalogButton = document.querySelector('#compare-catalog');
  const catalogStatus = document.querySelector('#catalog-status');
  const reviewExport = document.querySelector('#review-export');
  const reviewExportStatus = document.querySelector('#review-export-status');
  const CATALOG_URL = 'https://raw.githubusercontent.com/ShacktarMalacky/CyberCodeOnline/master/contribution/dungeon/layout/structure-mask.json';
  const size = CCOLabValidator.DEFAULT_SIZE;

  function exampleRoom() {
    const tiles = [];
    const middle = Math.floor(size / 2);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const border = x === 0 || y === 0 || x === size - 1 || y === size - 1;
        const door = CCOLabValidator.isDoor(x, y, size);
        tiles.push(border && !door ? '#' : ' ');
      }
    }
    return { rooms: [{ tiles }], bossRooms: [] };
  }

  let lastDungeonReport = null;
  let lastDungeonReportMode = 'validación local';

  function hideResults() {
    lastDungeonReport = null;
    reviewExport.hidden = true;
    emptyState.hidden = false;
    errorState.hidden = true;
    summary.hidden = true;
    summary.replaceChildren();
    roomResults.replaceChildren();
    resultHint.textContent = 'Esperando tu JSON';
  }

  function setError(message) {
    lastDungeonReport = null;
    reviewExport.hidden = true;
    emptyState.hidden = true;
    summary.hidden = true;
    roomResults.replaceChildren();
    errorState.hidden = false;
    errorState.textContent = message;
    resultHint.textContent = 'No se pudo validar';
  }

  function renderMap(container, room, invalid) {
    const map = document.createElement('div');
    map.className = `map${invalid ? ' map-invalid' : ''}`;
    map.setAttribute('role', 'img');
    map.setAttribute('aria-label', `Mapa de cuarto de ${size} por ${size}`);
    const fragment = document.createDocumentFragment();
    const tiles = Array.isArray(room && room.tiles) ? room.tiles : [];
    for (let index = 0; index < size * size; index += 1) {
      const x = index % size;
      const y = Math.floor(index / size);
      const tile = document.createElement('span');
      tile.className = 'tile';
      if (tiles[index] === '#') tile.classList.add('wall');
      else if (tiles[index] === ' ') tile.classList.add('floor');
      else tile.classList.add('bad-tile');
      if (CCOLabValidator.isDoor(x, y, size)) tile.classList.add('door');
      fragment.appendChild(tile);
    }
    map.appendChild(fragment);
    container.appendChild(map);
  }

  function renderResults(report) {
    lastDungeonReport = report;
    reviewExport.hidden = false;
    emptyState.hidden = true;
    errorState.hidden = true;
    summary.hidden = false;
    roomResults.replaceChildren();
    resultHint.textContent = `${report.total} ${report.total === 1 ? 'cuarto revisado' : 'cuartos revisados'}`;

    const headline = document.createElement('div');
    headline.className = `summary-headline ${report.invalidCount ? 'summary-warn' : 'summary-ok'}`;
    const mark = document.createElement('span');
    mark.className = 'summary-mark';
    mark.textContent = report.invalidCount ? '!' : '✓';
    const textWrap = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = report.invalidCount ? 'Hay cosas que corregir' : 'Todo listo para contribuir';
    const sub = document.createElement('span');
    sub.textContent = report.catalogChecked
      ? `${report.catalogDuplicateCount} duplicado${report.catalogDuplicateCount === 1 ? '' : 's'} contra el catálogo; ${report.validCount} de ${report.total} cuartos quedan sin problemas.`
      : report.invalidCount
        ? `${report.validCount} de ${report.total} cuartos pasaron.`
        : 'Todos los cuartos pasaron las validaciones locales.';
    textWrap.append(title, sub);
    headline.append(mark, textWrap);
    summary.appendChild(headline);

    for (const result of report.results) {
      const card = document.createElement('article');
      card.className = `room-card ${result.valid ? 'room-valid' : 'room-invalid'}`;
      const head = document.createElement('div');
      head.className = 'room-card-head';
      const label = document.createElement('strong');
      const typeName = result.group === 'rooms' ? 'Cuarto' : 'Cuarto de jefe';
      label.textContent = `${typeName} ${result.index + 1}`;
      const badge = document.createElement('span');
      badge.className = `status-badge ${result.valid ? 'status-ok' : 'status-bad'}`;
      badge.textContent = result.valid ? 'VÁLIDO' : `${result.errors.length} ${result.errors.length === 1 ? 'AVISO' : 'AVISOS'}`;
      head.append(label, badge);
      card.appendChild(head);
      renderMap(card, result.room, !result.valid);
      if (result.errors.length) {
        const list = document.createElement('ul');
        list.className = 'issue-list';
        for (const issue of result.errors) {
          const item = document.createElement('li');
          item.textContent = issue;
          list.appendChild(item);
        }
        card.appendChild(list);
      }
      if (Array.isArray(result.catalogSimilar) && result.catalogSimilar.length) {
        const details = document.createElement('details');
        details.className = 'similarity-panel';
        const summaryLine = document.createElement('summary');
        summaryLine.textContent = 'Diseños más parecidos del catálogo (referencia)';
        details.appendChild(summaryLine);
        const list = document.createElement('ul');
        for (const match of result.catalogSimilar) {
          const item = document.createElement('li');
          const groupName = result.group === 'rooms' ? 'Cuarto' : 'Cuarto de jefe';
          item.textContent = `${groupName} ${match.index + 1}: ${match.similarityPercent}% parecido · ${match.differentTiles} tiles diferentes`;
          list.appendChild(item);
        }
        details.appendChild(list);
        card.appendChild(details);
      }
      roomResults.appendChild(card);
    }
  }

  function parseInput() {
    if (!input.value.trim()) throw new Error('Pega o carga el JSON del aporte primero.');
    try {
      return JSON.parse(input.value);
    } catch (error) {
      throw new Error(`El JSON no es válido: ${error.message}`);
    }
  }

  function validate() {
    try {
      lastDungeonReportMode = 'validación local';
      renderResults(CCOLabValidator.validateDocument(parseInput(), size));
      catalogStatus.textContent = 'La comparación descarga el catálogo público de GitHub; tu JSON no se envía.';
    } catch (error) {
      setError(error.message);
    }
  }

  async function compareCatalog() {
    if (catalogButton.disabled) return;
    catalogButton.disabled = true;
    catalogStatus.textContent = 'Descargando el catálogo oficial público…';
    try {
      const response = await fetch(CATALOG_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`GitHub respondió ${response.status}.`);
      const catalog = await response.json();
      const report = CCOLabValidator.compareAgainstCatalog(parseInput(), catalog, size);
      lastDungeonReportMode = 'comparación con el catálogo público de master';
      renderResults(report);
      catalogStatus.textContent = `Comparado con ${catalog.rooms.length} cuartos y ${catalog.bossRooms.length} cuartos de jefe de structure-mask.json de master. ${report.catalogDuplicateCount} diseño${report.catalogDuplicateCount === 1 ? '' : 's'} coincide${report.catalogDuplicateCount === 1 ? '' : 'n'} con el catálogo; tu aporte se revisó localmente y no se envió.`;
    } catch (error) {
      catalogStatus.textContent = `No se pudo comparar: ${error.message} Puedes usar “Validar aporte” para la revisión local.`;
    } finally {
      catalogButton.disabled = false;
    }
  }

  function currentDungeonReportMarkdown() {
    if (!lastDungeonReport) throw new Error('Primero valida un dungeon para generar el reporte.');
    return CCOLabValidator.buildDungeonReviewMarkdown(lastDungeonReport, lastDungeonReportMode);
  }

  document.querySelector('#copy-review').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    try {
      await navigator.clipboard.writeText(currentDungeonReportMarkdown());
      reviewExportStatus.textContent = 'Reporte copiado. Puedes pegarlo en la descripción de tu PR o issue.';
    } catch (error) {
      reviewExportStatus.textContent = 'No se pudo copiar automáticamente. Descarga el .md y copia el texto desde ahí.';
    }
    button.blur();
  });

  document.querySelector('#download-review').addEventListener('click', () => {
    try {
      const blob = new Blob([currentDungeonReportMarkdown()], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cco-dungeon-review.md';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      reviewExportStatus.textContent = 'Reporte descargado localmente; no incluye el JSON del aporte.';
    } catch (error) {
      reviewExportStatus.textContent = error.message;
    }
  });

  input.addEventListener('input', () => {
    charCount.textContent = `${input.value.length.toLocaleString('es-MX')} caracteres`;
    if (!input.value.trim()) {
      hideResults();
    } else if (lastDungeonReport) {
      lastDungeonReport = null;
      reviewExport.hidden = true;
      reviewExportStatus.textContent = 'El aporte cambió; vuelve a validarlo para generar un reporte actualizado.';
    }
  });
  validateButton.addEventListener('click', validate);
  catalogButton.addEventListener('click', compareCatalog);
  clearButton.addEventListener('click', () => {
    input.value = '';
    charCount.textContent = '0 caracteres';
    hideResults();
    input.focus();
  });
  exampleButton.addEventListener('click', async () => {
    exampleButton.disabled = true;
    try {
      const response = await fetch('/sample.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('No se pudo cargar la muestra.');
      const sample = await response.json();
      input.value = `${JSON.stringify(sample, null, 2)}\n`;
      input.dispatchEvent(new Event('input'));
      validate();
    } catch (error) {
      setError(error.message || 'No se pudo cargar la muestra.');
    } finally {
      exampleButton.disabled = false;
    }
  });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      input.value = await file.text();
      input.dispatchEvent(new Event('input'));
      validate();
    } catch {
      setError('No se pudo leer el archivo. Prueba pegar el contenido directamente.');
    } finally {
      fileInput.value = '';
    }
  });
  input.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') validate();
  });

  const dungeonTab = document.querySelector('#tab-dungeons');
  const loreTab = document.querySelector('#tab-lore');
  const tipsTab = document.querySelector('#tab-tips');
  const translationTab = document.querySelector('#tab-translation');
  const localizationTab = document.querySelector('#tab-localization');
  const dungeonWorkspace = document.querySelector('#dungeon-workspace');
  const loreWorkspace = document.querySelector('#lore-workspace');
  const tipsWorkspace = document.querySelector('#tips-workspace');
  const translationWorkspace = document.querySelector('#translation-workspace');
  const localizationWorkspace = document.querySelector('#localization-workspace');
  const loreInput = document.querySelector('#lore-input');
  const loreDestination = document.querySelector('#lore-destination');
  const loreFilename = document.querySelector('#lore-filename');
  const loreFile = document.querySelector('#lore-file');
  const lorePreview = document.querySelector('#lore-preview');
  const loreReport = document.querySelector('#lore-report');
  const loreEmpty = document.querySelector('#lore-empty');
  const loreHint = document.querySelector('#lore-hint');
  const loreCharCount = document.querySelector('#lore-char-count');

  function selectTool(tool) {
    const isLore = tool === 'lore';
    const isTips = tool === 'tips';
    const isTranslation = tool === 'translation';
    const isLocalization = tool === 'localization';
    for (const [tab, active] of [[dungeonTab, !isLore && !isTips && !isTranslation && !isLocalization], [loreTab, isLore], [tipsTab, isTips], [translationTab, isTranslation], [localizationTab, isLocalization]]) {
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    }
    dungeonWorkspace.hidden = isLore || isTips || isTranslation;
    loreWorkspace.hidden = !isLore;
    tipsWorkspace.hidden = !isTips;
    translationWorkspace.hidden = !isTranslation;
    localizationWorkspace.hidden = !isLocalization;
  }

  function renderLore() {
    const report = CCOLabValidator.validateLoreNote(loreInput.value, loreFilename.value);
    loreEmpty.hidden = true;
    loreReport.hidden = false;
    lorePreview.innerHTML = CCOLabValidator.renderLorePreview(loreInput.value);
    loreHint.textContent = report.errors.length ? 'Revisa los errores' : report.warnings.length ? 'Revisión básica' : 'Formato básico correcto';
    loreReport.replaceChildren();
    const items = [
      ...report.errors.map((message) => ({ type: 'error', message })),
      ...report.warnings.map((message) => ({ type: 'warning', message })),
    ];
    if (items.length === 0) items.push({ type: 'ok', message: 'Nombre y archivo pasan las comprobaciones básicas.' });
    for (const item of items) {
      const line = document.createElement('p');
      line.className = `lore-check lore-check-${item.type}`;
      line.textContent = `${item.type === 'error' ? 'Error' : item.type === 'warning' ? 'Aviso' : 'OK'}: ${item.message}`;
      loreReport.appendChild(line);
    }
  }

  dungeonTab.addEventListener('click', () => selectTool('dungeons'));
  loreTab.addEventListener('click', () => selectTool('lore'));
  tipsTab.addEventListener('click', () => selectTool('tips'));
  translationTab.addEventListener('click', () => selectTool('translation'));
  localizationTab.addEventListener('click', () => selectTool('localization'));
  document.querySelector('#check-lore').addEventListener('click', renderLore);
  document.querySelector('#download-lore').addEventListener('click', () => {
    const report = CCOLabValidator.validateLoreNote(loreInput.value, loreFilename.value);
    if (report.errors.length) {
      renderLore();
      loreFilename.focus();
      return;
    }
    const blob = new Blob([report.normalizedText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = loreFilename.value.trim();
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    loreHint.textContent = 'Descarga iniciada';
  });
  document.querySelector('#copy-lore-path').addEventListener('click', async () => {
    try {
      const path = CCOLabValidator.buildLoreRepositoryPath(loreDestination.value, loreFilename.value);
      await navigator.clipboard.writeText(path);
      loreHint.textContent = `Ruta copiada: ${path}`;
    } catch (error) {
      loreHint.textContent = error.message || 'No se pudo copiar la ruta';
    }
  });
  document.querySelector('#clear-lore').addEventListener('click', () => {
    loreInput.value = '';
    loreCharCount.textContent = '0 caracteres';
    loreReport.hidden = true;
    loreReport.replaceChildren();
    lorePreview.replaceChildren();
    loreEmpty.hidden = false;
    loreHint.textContent = 'Lista para revisar';
    loreInput.focus();
  });
  loreInput.addEventListener('input', () => {
    loreCharCount.textContent = `${loreInput.value.length.toLocaleString('es-MX')} caracteres`;
    if (!loreInput.value.trim()) {
      lorePreview.replaceChildren();
      loreReport.hidden = true;
      loreEmpty.hidden = false;
      loreHint.textContent = 'Lista para revisar';
    }
  });
  loreFile.addEventListener('change', async () => {
    const file = loreFile.files && loreFile.files[0];
    if (!file) return;
    try {
      loreInput.value = await file.text();
      loreFilename.value = file.name;
      loreInput.dispatchEvent(new Event('input'));
      renderLore();
    } catch {
      loreHint.textContent = 'No se pudo leer el archivo';
    } finally {
      loreFile.value = '';
    }
  });
  loreInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') renderLore();
  });

  const tipsInput = document.querySelector('#tips-input');
  const tipsFile = document.querySelector('#tips-file');
  const tipsCharCount = document.querySelector('#tips-char-count');
  const tipsHint = document.querySelector('#tips-hint');
  const tipsEmpty = document.querySelector('#tips-empty');
  const tipsReport = document.querySelector('#tips-report');

  function renderTips() {
    const report = CCOLabValidator.validateTips(tipsInput.value);
    tipsEmpty.hidden = true;
    tipsReport.hidden = false;
    tipsReport.replaceChildren();
    tipsHint.textContent = `${report.tipCount} ${report.tipCount === 1 ? 'tip' : 'tips'} revisados`;
    const summary = document.createElement('p');
    summary.className = 'lore-check lore-check-ok';
    summary.textContent = `${report.tipCount} consejos no vacíos; ${report.commentCount} líneas de comentario ignoradas.`;
    tipsReport.appendChild(summary);
    const entries = [
      ...report.errors.map((issue) => ({ type: 'error', issue })),
      ...report.warnings.map((issue) => ({ type: 'warning', issue })),
    ];
    if (!entries.length) {
      const line = document.createElement('p');
      line.className = 'lore-check lore-check-ok';
      line.textContent = 'No se detectaron problemas de formato evidentes.';
      tipsReport.appendChild(line);
    }
    for (const { type, issue } of entries) {
      const line = document.createElement('p');
      line.className = `lore-check lore-check-${type}`;
      line.textContent = `${type === 'error' ? 'Error' : 'Aviso'} · línea ${issue.line}: ${issue.message}`;
      tipsReport.appendChild(line);
    }
  }

  document.querySelector('#check-tips').addEventListener('click', renderTips);
  document.querySelector('#clear-tips').addEventListener('click', () => {
    tipsInput.value = '';
    tipsCharCount.textContent = '0 caracteres';
    tipsReport.hidden = true;
    tipsReport.replaceChildren();
    tipsEmpty.hidden = false;
    tipsHint.textContent = 'Lista para revisar';
    tipsInput.focus();
  });
  tipsInput.addEventListener('input', () => {
    tipsCharCount.textContent = `${tipsInput.value.length.toLocaleString('es-MX')} caracteres`;
    if (!tipsInput.value.trim()) {
      tipsReport.hidden = true;
      tipsEmpty.hidden = false;
      tipsHint.textContent = 'Lista para revisar';
    }
  });
  tipsFile.addEventListener('change', async () => {
    const file = tipsFile.files && tipsFile.files[0];
    if (!file) return;
    try {
      tipsInput.value = await file.text();
      tipsInput.dispatchEvent(new Event('input'));
      renderTips();
    } catch {
      tipsHint.textContent = 'No se pudo leer el archivo';
    } finally {
      tipsFile.value = '';
    }
  });
  tipsInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') renderTips();
  });

  const langSource = document.querySelector('#lang-source');
  const langTranslation = document.querySelector('#lang-translation');
  const langCount = document.querySelector('#lang-count');
  const langHint = document.querySelector('#lang-hint');
  const langEmpty = document.querySelector('#lang-empty');
  const langReport = document.querySelector('#lang-report');
  const downloadLanguageReport = document.querySelector('#download-language-report');
  let lastLanguageReport = null;
  const updateLangCount = () => { langCount.textContent = `${langSource.value.length.toLocaleString('es-MX')} / ${langTranslation.value.length.toLocaleString('es-MX')} caracteres`; };
  async function loadLocale(code, target, label) {
    const status = document.querySelector('#lang-load-status'); status.textContent = `Cargando ${label} desde master…`;
    try {
      const url = `https://raw.githubusercontent.com/ShacktarMalacky/CyberCodeOnline/master/contribution/lang/${encodeURIComponent(code)}.json`;
      const response = await fetch(url, { cache: 'no-store' }); if (!response.ok) throw new Error(`GitHub respondió ${response.status}.`);
      const text = await response.text(); JSON.parse(text); target.value = text; target.dispatchEvent(new Event('input'));
      status.textContent = `${label} cargado desde master.`;
    } catch (error) { status.textContent = `No se pudo cargar: ${error.message}. Puedes abrir el archivo local.`; }
  }
  document.querySelector('#load-english-lang').addEventListener('click', () => loadLocale('en', langSource, 'Inglés'));
  document.querySelector('#load-translated-lang').addEventListener('click', () => loadLocale(document.querySelector('#lang-name').value, langTranslation, 'Idioma'));
  function renderLanguageReport() {
    const report = CCOLabValidator.compareLanguageJson(langSource.value, langTranslation.value);
    lastLanguageReport = { ...report, checkedAt: new Date().toISOString() }; downloadLanguageReport.disabled = false;
    langEmpty.hidden = true; langReport.hidden = false; langReport.replaceChildren();
    const counts = report.issues.reduce((a, x) => { a[x.type]=(a[x.type]||0)+1; return a; }, {});
    langHint.textContent = `${report.checkedPaths} entradas · ${report.issues.length} hallazgos`;
    const summary=document.createElement('p');summary.className='lore-check lore-check-ok';summary.textContent=`Comparadas ${report.checkedPaths} entradas: ${counts.error||0} diferencias estructurales y ${counts.warning||0} avisos.`;langReport.appendChild(summary);
    if (!report.issues.length) { const ok=document.createElement('p');ok.className='lore-check lore-check-ok';ok.textContent='No se detectaron diferencias.';langReport.appendChild(ok); }
    for (const issue of report.issues) { const row=document.createElement('p');row.className=`lore-check lore-check-${issue.type}`;row.textContent=`${issue.type==='error'?'Estructura':'Aviso'} · ${issue.path||'/'}: ${issue.message}`;langReport.appendChild(row); }
  }
  document.querySelector('#compare-languages').addEventListener('click', renderLanguageReport);
  document.querySelector('#clear-languages').addEventListener('click',()=>{langSource.value='';langTranslation.value='';updateLangCount();lastLanguageReport=null;downloadLanguageReport.disabled=true;langReport.replaceChildren();langReport.hidden=true;langEmpty.hidden=false;langHint.textContent='Listo para comparar';});
  downloadLanguageReport.addEventListener('click',()=>{if(!lastLanguageReport)return;const blob=new Blob([JSON.stringify(lastLanguageReport,null,2)+'\\n'],{type:'application/json;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='cco-language-review.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  for (const [input,fileInput] of [[langSource,document.querySelector('#lang-source-file')],[langTranslation,document.querySelector('#lang-translation-file')]]) {
    input.addEventListener('input',updateLangCount);fileInput.addEventListener('change',async()=>{const file=fileInput.files&&fileInput.files[0];if(!file)return;try{input.value=await file.text();updateLangCount();}catch{langHint.textContent='No se pudo leer el archivo';}finally{fileInput.value='';}});input.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter')renderLanguageReport();});
  }

  const tutorialSource = document.querySelector('#tutorial-source');
  const tutorialTranslation = document.querySelector('#tutorial-translation');
  const tutorialCount = document.querySelector('#tutorial-count');
  const tutorialHint = document.querySelector('#tutorial-hint');
  const tutorialEmpty = document.querySelector('#tutorial-empty');
  const tutorialReport = document.querySelector('#tutorial-report');

  function updateTutorialCount() {
    tutorialCount.textContent = `${tutorialSource.value.length.toLocaleString('es-MX')} / ${tutorialTranslation.value.length.toLocaleString('es-MX')} caracteres`;
  }

  function renderTutorialComparison() {
    const report = CCOLabValidator.compareTutorialStructure(tutorialSource.value, tutorialTranslation.value);
    tutorialEmpty.hidden = true;
    tutorialReport.hidden = false;
    tutorialReport.replaceChildren();
    tutorialHint.textContent = `${report.summaryCount} diferencias estructurales posibles`;
    const intro = document.createElement('p');
    intro.className = 'lore-check lore-check-ok';
    intro.textContent = `Encabezados: ${report.headings.sourceCount} en inglés y ${report.headings.translationCount} en la traducción. Imágenes: ${report.images.sourceCount} y ${report.images.translationCount}. Revisa las diferencias; los idiomas pueden estructurarse distinto.`;
    tutorialReport.appendChild(intro);
    for (const item of report.issues) {
      const line = document.createElement('p');
      line.className = 'lore-check lore-check-warning';
      line.textContent = item.message;
      tutorialReport.appendChild(line);
    }
    if (!report.issues.length) {
      const line = document.createElement('p');
      line.className = 'lore-check lore-check-ok';
      line.textContent = 'No se detectaron diferencias estructurales básicas.';
      tutorialReport.appendChild(line);
    }
  }

  document.querySelector('#compare-tutorials').addEventListener('click', renderTutorialComparison);
  document.querySelector('#clear-tutorials').addEventListener('click', () => {
    tutorialSource.value = '';
    tutorialTranslation.value = '';
    updateTutorialCount();
    tutorialReport.replaceChildren();
    tutorialReport.hidden = true;
    tutorialEmpty.hidden = false;
    tutorialHint.textContent = 'Listo para comparar';
  });
  for (const [input, fileInput] of [[tutorialSource, document.querySelector('#tutorial-source-file')], [tutorialTranslation, document.querySelector('#tutorial-translation-file')]]) {
    input.addEventListener('input', updateTutorialCount);
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      try { input.value = await file.text(); updateTutorialCount(); }
      catch { tutorialHint.textContent = 'No se pudo leer el archivo'; }
      finally { fileInput.value = ''; }
    });
    input.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') renderTutorialComparison();
    });
  }
})();
