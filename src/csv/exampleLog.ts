const START = Date.UTC(2026, 11, 1, 6);
const STEP = 10;

/** A CSV file as a machine could write it: 100 rows per second, five columns, and one single row with a hard impact. */
export function makeExampleLog(rows: number): File {
  const bytes = new Uint8Array(rows * 72 + 100);
  let at = 0;

  function text(value: string) {
    for (let i = 0; i < value.length; i++) bytes[at++] = value.charCodeAt(i);
  }
  /** Digits are written directly, a million rows take a fraction of a second. */
  function number(value: number, decimals: number) {
    let whole = Math.round(Math.abs(value) * 10 ** decimals);
    if (value < 0 && whole > 0) bytes[at++] = 45;
    let digits = decimals + 1;
    while (10 ** digits <= whole) digits++;
    for (let i = digits - 1; i >= 0; i--) {
      bytes[at + i + (i >= digits - decimals ? 1 : 0)] = 48 + (whole % 10);
      whole = Math.floor(whole / 10);
    }
    if (decimals > 0) bytes[at + digits - decimals] = 46;
    at += digits + (decimals > 0 ? 1 : 0);
  }
  const noise = () => Math.random() + Math.random() - 1;

  text('time,speed rpm,current A,temperature C,vibration g,pressure bar\n');
  const impact = Math.floor(rows * (0.3 + 0.5 * Math.random()));
  let second = '';
  let speed = 0;
  let temperature = 24;
  let load = 0;
  for (let row = 0; row < rows; row++) {
    const time = START + row * STEP;
    if (row === 0 || time % 1000 === 0) second = new Date(time).toISOString().slice(0, 20);
    text(second);
    const milliseconds = time % 1000;
    bytes[at++] = 48 + Math.floor(milliseconds / 100);
    bytes[at++] = 48 + Math.floor(milliseconds / 10) % 10;
    bytes[at++] = 48;

    // One part takes four minutes, three of them with the tool in the material.
    const phase = (row * STEP / 240000) % 1;
    const cutting = phase > 0.08 && phase < 0.8;
    speed += ((phase < 0.85 ? 8000 + 2500 * Math.sin(row / 160000) : 0) - speed) * 0.002;
    load += ((cutting ? 14 + 5 * Math.sin(phase * 25) : 2) - load) * 0.004;
    temperature += (24 + load * 2.4 - temperature) * 0.00006;

    bytes[at++] = 44;
    number(speed + 12 * noise(), 0);
    bytes[at++] = 44;
    number(load + 0.6 * noise(), 2);
    bytes[at++] = 44;
    number(temperature + 0.05 * noise(), 2);
    bytes[at++] = 44;
    number(row === impact ? 9.7 : (0.1 + speed / 14000 + load / 24) * noise(), 3);
    bytes[at++] = 44;
    number(6 + 0.8 * Math.sin(row / 900) + 0.08 * noise(), 2);
    bytes[at++] = 10;
  }
  return new File([bytes.subarray(0, at)], 'example-log.csv', { type: 'text/csv' });
}
