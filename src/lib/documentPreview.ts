import JSZip from 'jszip';

export type DocxBlock =
  | { type: 'heading'; text: string; level: 1 | 2 | 3 }
  | { type: 'paragraph'; text: string; isListItem?: boolean; isBold?: boolean }
  | { type: 'table'; rows: string[][] };

export interface DocxPreviewData {
  blocks: DocxBlock[];
}

export interface XlsxSheetData {
  name: string;
  rows: string[][];
  truncated: boolean;
}

export interface XlsxPreviewData {
  sheets: XlsxSheetData[];
}

function getElementsByLocalName(parent: Element | Document, localName: string): Element[] {
  const result: Element[] = [];
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName === localName) {
      result.push(el);
    }
  }
  return result;
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const result: Element[] = [];
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (child.localName === localName) {
      result.push(child);
    }
  }
  return result;
}

function extractParagraphText(pEl: Element): string {
  const parts: string[] = [];
  const runs = getDirectChildrenByLocalName(pEl, 'r');
  if (runs.length === 0) {
    const texts = getElementsByLocalName(pEl, 't');
    return texts.map((t) => t.textContent || '').join('');
  }

  for (const r of runs) {
    for (let i = 0; i < r.children.length; i += 1) {
      const child = r.children[i];
      if (child.localName === 't') {
        parts.push(child.textContent || '');
      } else if (child.localName === 'tab') {
        parts.push('  ');
      } else if (child.localName === 'br') {
        parts.push('\n');
      }
    }
  }
  return parts.join('');
}

export async function parseDocxPreview(blob: Blob): Promise<DocxPreviewData> {
  const zip = await JSZip.loadAsync(blob);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Isi dokumen Word (word/document.xml) tidak ditemukan.');
  }

  const xmlText = await docEntry.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const bodyEl = getElementsByLocalName(xmlDoc, 'body')[0];
  if (!bodyEl) {
    return { blocks: [] };
  }

  const blocks: DocxBlock[] = [];
  for (let i = 0; i < bodyEl.children.length; i += 1) {
    const node = bodyEl.children[i];
    if (node.localName === 'p') {
      const text = extractParagraphText(node).trim();
      if (!text) continue;

      const pPr = getDirectChildrenByLocalName(node, 'pPr')[0];
      const pStyle = pPr ? getDirectChildrenByLocalName(pPr, 'pStyle')[0] : undefined;
      const styleVal = (
        pStyle?.getAttribute('w:val') ||
        pStyle?.getAttribute('val') ||
        ''
      ).toLowerCase();

      const hasNumPr = Boolean(pPr && getDirectChildrenByLocalName(pPr, 'numPr').length > 0);
      const firstRun = getDirectChildrenByLocalName(node, 'r')[0];
      const rPr = firstRun ? getDirectChildrenByLocalName(firstRun, 'rPr')[0] : undefined;
      const isBold = Boolean(rPr && getDirectChildrenByLocalName(rPr, 'b').length > 0);

      if (styleVal.includes('title') || styleVal.includes('heading1')) {
        blocks.push({ type: 'heading', text, level: 1 });
      } else if (styleVal.includes('heading2') || styleVal.includes('subtitle')) {
        blocks.push({ type: 'heading', text, level: 2 });
      } else if (styleVal.includes('heading')) {
        blocks.push({ type: 'heading', text, level: 3 });
      } else {
        blocks.push({
          type: 'paragraph',
          text,
          isListItem: hasNumPr,
          isBold: isBold && blocks.length === 0,
        });
      }
    } else if (node.localName === 'tbl') {
      const rows: string[][] = [];
      const trs = getDirectChildrenByLocalName(node, 'tr');
      for (const tr of trs) {
        const rowCells: string[] = [];
        const tcs = getDirectChildrenByLocalName(tr, 'tc');
        for (const tc of tcs) {
          const cellParagraphs = getDirectChildrenByLocalName(tc, 'p')
            .map((p) => extractParagraphText(p).trim())
            .filter(Boolean);
          rowCells.push(cellParagraphs.join(' '));
        }
        if (rowCells.some((c) => c.length > 0)) {
          rows.push(rowCells);
        }
      }
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
    }
  }

  return { blocks };
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

export async function parseXlsxPreview(blob: Blob): Promise<XlsxPreviewData> {
  const zip = await JSZip.loadAsync(blob);
  const parser = new DOMParser();

  // 1. Load shared strings if present
  const sharedStrings: string[] = [];
  const sharedEntry = zip.file('xl/sharedStrings.xml');
  if (sharedEntry) {
    const sharedXml = parser.parseFromString(await sharedEntry.async('text'), 'application/xml');
    const siList = getElementsByLocalName(sharedXml, 'si');
    for (const si of siList) {
      const tEls = getElementsByLocalName(si, 't');
      sharedStrings.push(tEls.map((t) => t.textContent || '').join(''));
    }
  }

  // 2. Discover sheet names & targets
  const sheetEntries: { name: string; path: string }[] = [];
  const workbookEntry = zip.file('xl/workbook.xml');
  const relsEntry = zip.file('xl/_rels/workbook.xml.rels');

  if (workbookEntry) {
    const wbXml = parser.parseFromString(await workbookEntry.async('text'), 'application/xml');
    const relMap = new Map<string, string>();
    if (relsEntry) {
      const relsXml = parser.parseFromString(await relsEntry.async('text'), 'application/xml');
      const rels = getElementsByLocalName(relsXml, 'Relationship');
      for (const rel of rels) {
        const id = rel.getAttribute('Id') || '';
        const target = rel.getAttribute('Target') || '';
        if (id && target) {
          const normalized = target.startsWith('/')
            ? target.slice(1)
            : target.startsWith('xl/')
            ? target
            : `xl/${target}`;
          relMap.set(id, normalized);
        }
      }
    }

    const sheets = getElementsByLocalName(wbXml, 'sheet');
    sheets.forEach((sEl, index) => {
      const name = sEl.getAttribute('name') || `Sheet ${index + 1}`;
      const rId =
        sEl.getAttribute('r:id') ||
        sEl.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id'
        ) ||
        '';
      const mappedPath = relMap.get(rId) || `xl/worksheets/sheet${index + 1}.xml`;
      if (zip.file(mappedPath)) {
        sheetEntries.push({ name, path: mappedPath });
      }
    });
  }

  if (sheetEntries.length === 0) {
    const fallbackPaths = Object.keys(zip.files)
      .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
      .sort();
    fallbackPaths.forEach((p, idx) => {
      sheetEntries.push({ name: `Sheet ${idx + 1}`, path: p });
    });
  }

  const MAX_ROWS = 150;
  const MAX_COLS = 24;
  const parsedSheets: XlsxSheetData[] = [];

  for (const sheetMeta of sheetEntries.slice(0, 8)) {
    const entry = zip.file(sheetMeta.path);
    if (!entry) continue;
    const sheetXml = parser.parseFromString(await entry.async('text'), 'application/xml');
    const rowEls = getElementsByLocalName(sheetXml, 'row');
    const truncated = rowEls.length > MAX_ROWS;

    const rawRows: string[][] = [];
    let maxColCount = 1;

    for (const rowEl of rowEls.slice(0, MAX_ROWS)) {
      const rowCells: string[] = [];
      const cellEls = getDirectChildrenByLocalName(rowEl, 'c');
      let fallbackCol = 0;

      for (const cEl of cellEls) {
        const ref = cEl.getAttribute('r') || '';
        const colLetters = ref.replace(/[0-9]/g, '').toUpperCase();
        const colIdx = colLetters ? columnLettersToIndex(colLetters) : fallbackCol;
        fallbackCol = colIdx + 1;
        if (colIdx >= MAX_COLS) continue;

        const type = cEl.getAttribute('t') || '';
        let value = '';

        if (type === 'inlineStr') {
          const tEls = getElementsByLocalName(cEl, 't');
          value = tEls.map((t) => t.textContent || '').join('');
        } else if (type === 's') {
          const vEl = getDirectChildrenByLocalName(cEl, 'v')[0];
          const strIdx = Number(vEl?.textContent || -1);
          value = strIdx >= 0 && strIdx < sharedStrings.length ? sharedStrings[strIdx] : '';
        } else if (type === 'b') {
          const vEl = getDirectChildrenByLocalName(cEl, 'v')[0];
          value = vEl?.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          const vEl = getDirectChildrenByLocalName(cEl, 'v')[0];
          value = vEl?.textContent || '';
        }

        while (rowCells.length <= colIdx) {
          rowCells.push('');
        }
        rowCells[colIdx] = value;
      }

      if (rowCells.length > maxColCount) {
        maxColCount = rowCells.length;
      }
      if (rowCells.some((cell) => cell.trim() !== '')) {
        rawRows.push(rowCells);
      }
    }

    const normalizedRows = rawRows.map((r) => {
      const padded = [...r];
      while (padded.length < maxColCount) padded.push('');
      return padded;
    });

    parsedSheets.push({
      name: sheetMeta.name,
      rows: normalizedRows,
      truncated,
    });
  }

  return { sheets: parsedSheets };
}
