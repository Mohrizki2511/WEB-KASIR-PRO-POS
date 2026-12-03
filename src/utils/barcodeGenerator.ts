const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const CODE_START_B = 104;
const CODE_START_C = 105;
const CODE_SWITCH_B = 100;
const CODE_SWITCH_C = 99;
const CODE_STOP = 106;

function countLeadingDigits(text: string, startIndex: number): number {
  let count = 0;
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (ch >= '0' && ch <= '9') count++;
    else break;
  }
  return count;
}

export function encodeCode128Modules(rawContent: string, quietModules = 10): boolean[] {
  const sanitized =
    rawContent
      .trim()
      .split('')
      .filter((ch) => {
        const c = ch.charCodeAt(0);
        return c >= 32 && c <= 126;
      })
      .join('') || '0';

  const codes: number[] = [];
  let inCodeC = countLeadingDigits(sanitized, 0) >= 4;
  codes.push(inCodeC ? CODE_START_C : CODE_START_B);

  let idx = 0;
  while (idx < sanitized.length) {
    if (inCodeC) {
      if (
        idx + 1 < sanitized.length &&
        sanitized[idx] >= '0' &&
        sanitized[idx] <= '9' &&
        sanitized[idx + 1] >= '0' &&
        sanitized[idx + 1] <= '9'
      ) {
        const pair = Number(sanitized.slice(idx, idx + 2));
        codes.push(pair);
        idx += 2;
      } else {
        codes.push(CODE_SWITCH_B);
        inCodeC = false;
      }
    } else {
      const digitRun = countLeadingDigits(sanitized, idx);
      const useC =
        (digitRun >= 4 && (digitRun % 2 === 0 || idx + digitRun < sanitized.length)) ||
        (digitRun >= 2 && idx + digitRun === sanitized.length && digitRun % 2 === 0);
      if (useC && digitRun >= 4) {
        if (digitRun % 2 === 1) {
          codes.push(sanitized.charCodeAt(idx) - 32);
          idx += 1;
        }
        codes.push(CODE_SWITCH_C);
        inCodeC = true;
      } else {
        codes.push(sanitized.charCodeAt(idx) - 32);
        idx += 1;
      }
    }
  }

  let checksum = codes[0];
  for (let i = 1; i < codes.length; i++) {
    checksum += codes[i] * i;
  }
  codes.push(checksum % 103);
  codes.push(CODE_STOP);

  const modules: boolean[] = [];
  for (let i = 0; i < quietModules; i++) modules.push(false);
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    let isBar = true;
    for (const ch of pattern) {
      const width = Number(ch);
      for (let w = 0; w < width; w++) {
        modules.push(isBar);
      }
      isBar = !isBar;
    }
  }
  for (let i = 0; i < quietModules; i++) modules.push(false);
  return modules;
}
