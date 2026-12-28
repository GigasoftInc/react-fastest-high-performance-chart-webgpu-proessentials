export interface Column {
  name: string;
  /** Not a number where the file has no value. */
  values: Float32Array;
  lowest: number;
  highest: number;
}

export interface Log {
  rows: number;
  /** One place on the X axis per row, always going up: milliseconds since 1970, numbers of the first column, or the number of the row. */
  x: Float64Array;
  kind: 'time' | 'number' | 'row';
  xName: string;
  columns: Column[];
  /** Columns that have text instead of numbers. */
  leftOut: string[];
}

/** What the first lines of a file say about the rest. */
interface Format {
  delimiter: string;
  decimal: string;
  /** Lines before the first row with values. */
  skip: number;
  names: string[];
  isNumber: boolean[];
  x: 'iso' | 'milliseconds' | 'seconds' | 'number' | 'row';
}

const SAMPLE = 65536;
const MOST_VALUES = 100_000_000;

const NUMBER = /^[+-]?(\d+[.,]?\d*|[.,]\d+)(e[+-]?\d+)?$/i;
const ISO = /^\d{4}-\d\d-\d\d([T ]\d\d:\d\d(:\d\d([.,]\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/;

/** Reads a file of numbers piece by piece, so it never is in memory as text. */
export async function readCsv(file: Blob, onProgress: (share: number) => void): Promise<Log> {
  const format = findFormat(await firstText(file), file.size <= SAMPLE);
  const { names, isNumber } = format;
  const delimiter = format.delimiter.charCodeAt(0);
  const decimal = format.decimal.charCodeAt(0);
  const hasX = format.x !== 'row';

  const numbers = names.map((_, i) => i).filter(i => isNumber[i] && !(hasX && i === 0));
  /** The list for each column of the file, or nothing for text. */
  const lists: (Float32Array | undefined)[] = [];
  let capacity = 1024;
  let x = new Float64Array(capacity);
  for (const i of numbers) lists[i] = new Float32Array(capacity);

  function grow(rows: number) {
    if (rows * numbers.length > MOST_VALUES) throw new Error('This file has more than 100 million values.');
    capacity = rows;
    const larger = new Float64Array(capacity);
    larger.set(x);
    x = larger;
    for (const i of numbers) {
      const list = new Float32Array(capacity);
      list.set(lists[i]!);
      lists[i] = list;
    }
  }

  const field = new Uint8Array(64);
  let length = 0;
  let column = 0;
  let row = 0;
  let line = 0;
  let quoted = false;
  let empty = true;
  let inOrder = true;
  let read = 0;

  function endField() {
    if (line >= format.skip) {
      if (column === 0 && hasX) x[row] = place(field, length, format.x, decimal);
      else {
        const list = lists[column];
        if (list) list[row] = parseNumber(field, length, decimal);
      }
    }
    length = 0;
    column++;
  }

  function endLine() {
    endField();
    if (line >= format.skip && !empty) {
      if (!hasX) x[row] = row + 1;
      if (!Number.isNaN(x[row])) {
        for (const i of numbers) if (i >= column) lists[i]![row] = NaN;
        if (row > 0 && x[row] < x[row - 1]) inOrder = false;
        row++;
        // Room for the rest, by the length of the rows until now.
        if (row === capacity) grow(Math.max(capacity * 2, Math.ceil(row / read * file.size * 1.05)));
      }
    }
    column = 0;
    empty = true;
    line++;
  }

  const reader = file.stream().getReader();
  for (;;) {
    const { done, value: bytes } = await reader.read();
    if (done) break;
    read += bytes.length;
    for (let i = 0; i < bytes.length; i++) {
      const byte = bytes[i];
      if (byte === QUOTE && (quoted || length === 0)) quoted = !quoted;
      else if (!quoted && byte === delimiter) { endField(); empty = false; }
      else if (!quoted && byte === NEW_LINE) endLine();
      else if (byte !== RETURN && (byte !== SPACE || length > 0)) {
        empty = false;
        if (length < field.length) field[length++] = byte;
      }
    }
    onProgress(read / file.size);
  }
  if (!empty) endLine();
  if (row < 2) throw new Error('No rows with numbers were found in this file.');

  x = x.slice(0, row);
  const order = inOrder ? undefined : findOrder(x);
  return {
    rows: row,
    x: order ? inThisOrder(x, order, new Float64Array(row)) : x,
    kind: format.x === 'row' || format.x === 'number' ? format.x : 'time',
    xName: hasX ? names[0] : 'Row',
    columns: numbers.map(i => {
      const list = lists[i]!;
      const values = order ? inThisOrder(list, order, new Float32Array(row)) : list.slice(0, row);
      // The memory is needed for the next column.
      lists[i] = undefined;
      return measure(names[i], values);
    }).filter(({ lowest }) => lowest !== Infinity),
    leftOut: names.filter((_, i) => !isNumber[i] && !(hasX && i === 0)),
  };
}

const NEW_LINE = 10, RETURN = 13, SPACE = 32, QUOTE = 34, PLUS = 43, COMMA = 44, MINUS = 45, POINT = 46, ZERO = 48, NINE = 57, COLON = 58;

const isDigit = (byte: number) => byte >= ZERO && byte <= NINE;

/** Much faster than making a text of each value. */
function parseNumber(field: Uint8Array, length: number, decimal: number) {
  let i = field[0] === MINUS || field[0] === PLUS ? 1 : 0;
  let digits = 0;
  let value = 0;
  let exponent = 0;
  let fraction = false;
  for (; i < length; i++) {
    const byte = field[i];
    if (isDigit(byte)) {
      value = value * 10 + byte - ZERO;
      digits++;
      if (fraction) exponent--;
    } else if (byte === decimal && !fraction) {
      fraction = true;
    } else if ((byte | 32) === 101 && digits > 0) {
      exponent += Number(String.fromCharCode(...field.subarray(i + 1, length)));
      break;
    } else if (byte === SPACE) {
      break;
    } else {
      return NaN;
    }
  }
  if (digits === 0) return NaN;
  const result = exponent < 0 ? value / 10 ** -exponent : value * 10 ** exponent;
  return field[0] === MINUS ? -result : result;
}

function place(field: Uint8Array, length: number, kind: Format['x'], decimal: number) {
  if (kind === 'iso') return parseTime(field, length);
  return parseNumber(field, length, decimal) * (kind === 'seconds' ? 1000 : 1);
}

let day = NaN;
let dayStart = 0;

/** 2026-12-01T06:30:15.250 as milliseconds. The time is taken as it stands in the file, without a change of the time zone. */
function parseTime(field: Uint8Array, length: number) {
  if (length < 10) return NaN;
  for (let i = 0; i < 10; i++) if (i !== 4 && i !== 7 && !isDigit(field[i])) return NaN;
  const two = (i: number) => (i + 1 < length && isDigit(field[i]) && isDigit(field[i + 1]) ? (field[i] - ZERO) * 10 + field[i + 1] - ZERO : 0);
  const date = (two(0) * 100 + two(2)) * 10000 + two(5) * 100 + two(8);
  if (date !== day) {
    day = date;
    dayStart = Date.UTC(two(0) * 100 + two(2), two(5) - 1, two(8));
  }
  const seconds = field[16] === COLON ? two(17) : 0;
  let milliseconds = 0;
  if (field[19] === POINT || field[19] === COMMA) for (let i = 20, size = 100; i < length && isDigit(field[i]); i++, size /= 10) milliseconds += (field[i] - ZERO) * size;
  return dayStart + two(11) * 3600000 + two(14) * 60000 + seconds * 1000 + milliseconds;
}

/** The rows from the first time to the last one. */
function findOrder(x: Float64Array) {
  const order = new Uint32Array(x.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  return order.sort((a, b) => x[a] - x[b] || a - b);
}

function inThisOrder<List extends Float32Array | Float64Array>(from: List, order: Uint32Array, to: List) {
  for (let i = 0; i < order.length; i++) to[i] = from[order[i]];
  return to;
}

function measure(name: string, values: Float32Array): Column {
  let lowest = Infinity;
  let highest = -Infinity;
  for (const value of values) {
    if (value < lowest) lowest = value;
    if (value > highest) highest = value;
  }
  return { name, values, lowest, highest };
}

async function firstText(file: Blob) {
  const bytes = new Uint8Array(await file.slice(0, SAMPLE).arrayBuffer());
  if (bytes.length === 0) throw new Error('This file is empty.');
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error('This is an Excel workbook or a zip file. Please save the table as CSV first.');
  if (bytes.includes(0)) throw new Error('This file is no text. Please choose a CSV file, saved as UTF-8.');
  try {
    // The last character can be cut in half.
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function findFormat(text: string, whole: boolean): Format {
  const lines = text.split('\n').map(line => line.replace(/\r$/, ''));
  // The last line can be cut.
  if (!whole) lines.pop();
  const filled = lines.filter(line => line.trim() !== '');

  // A comma can also be the decimal sign, so it comes last.
  let delimiter = ',';
  let width = 1;
  for (const candidate of ['\t', ';', ',']) {
    const widths = filled.map(line => split(line, candidate).length);
    const usual = mode(widths);
    if (usual > 1 && widths.filter(count => count === usual).length > filled.length / 2) {
      delimiter = candidate;
      width = usual;
      break;
    }
  }

  const table = lines.map(line => split(line, delimiter));
  const isValue = (cell: string) => NUMBER.test(cell) || ISO.test(cell);
  const skip = table.findIndex(cells => cells.length === width && cells.some(isValue) && cells.every((cell, i) => cell === '' || isValue(cell) || !isValue(cellBelow(table, i, width))));
  if (skip < 0) throw new Error('No columns with numbers were found in this file.');

  const sample = table.slice(skip, skip + 400).filter(cells => cells.length === width);
  const every = (i: number, test: (cell: string) => boolean) => {
    const cells = sample.map(row => row[i]).filter(cell => cell !== '');
    return cells.length > 0 && cells.filter(test).length >= cells.length * 0.9;
  };
  const isNumber = Array.from({ length: width }, (_, i) => every(i, cell => NUMBER.test(cell)));
  const isIso = every(0, cell => ISO.test(cell));
  if (!isNumber.some((number, i) => number && (i > 0 || !isIso))) throw new Error('No columns with numbers were found in this file.');

  const heads = table.slice(0, skip).filter(cells => cells.length === width);
  const names = Array.from({ length: width }, (_, i) => heads.slice(-2).map(cells => cells[i]).filter(Boolean).join(' ') || `Column ${i + 1}`);
  const decimal = delimiter !== ',' && sample.some(row => row.some(cell => NUMBER.test(cell) && cell.includes(','))) ? ',' : '.';

  return { delimiter, decimal, skip, names, isNumber, x: findX(sample.map(row => row[0].replace(',', '.')), isIso, isNumber) };
}

/** The first column is the X axis when it has times, or numbers that only go up. */
function findX(first: string[], isIso: boolean, isNumber: boolean[]): Format['x'] {
  if (isIso) return 'iso';
  if (!isNumber[0] || !isNumber.some((number, i) => number && i > 0)) return 'row';
  const values = first.filter(cell => cell !== '').map(Number);
  if (values.length < 3 || values.some((value, i) => i > 0 && value <= values[i - 1])) return 'row';
  // From 2001 to 2100.
  if (values[0] > 1e12 && values[0] < 4.2e12) return 'milliseconds';
  if (values[0] > 1e9 && values[0] < 4.2e9) return 'seconds';
  return 'number';
}

/** The value that a column has in the middle of the first lines, where no heading is anymore. */
function cellBelow(table: string[][], column: number, width: number) {
  const rows = table.filter(cells => cells.length === width && cells[column] !== '');
  return rows[Math.floor(rows.length / 2)]?.[column] ?? '';
}

function split(line: string, delimiter: string) {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (const character of line) {
    if (character === '"' && (quoted || cell.trim() === '')) quoted = !quoted;
    else if (character === delimiter && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else cell += character;
  }
  cells.push(cell.trim());
  return cells;
}

function mode(numbers: number[]) {
  const counts = new Map<number, number>();
  for (const number of numbers) counts.set(number, (counts.get(number) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}
