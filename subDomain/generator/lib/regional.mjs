/**
 * 地区格式规则层（regional-format）
 *
 * 目的：让每个语言版本的「行为」跟英文版不一样，而不是只换文案。
 * 这里放的都是可验证的硬规则：数字分组/千分位/小数点、电话号码的国际区号、
 * 本地号码位数范围与示例。构建时注入到页面，运行时由各工具读取。
 *
 * 与文案无关，所以新增语言只要在这里补一行，不必改语言包。
 */

/** thou = 千分位符，dec = 小数点，group = '3'(西式 3 位) | 'indian'(2,2,3 lakh/crore) */
export const REGIONAL = {
  jp:      { thou: ',', dec: '.', group: '3',      phone: { dial: '81',  min: 10, max: 11, example: '090-1234-5678' } },
  en:      { thou: ',', dec: '.', group: '3',      phone: { dial: '1',   min: 10, max: 10, example: '(415) 555-0132' } },
  'zh-cn': { thou: ',', dec: '.', group: '3',      phone: { dial: '86',  min: 11, max: 11, example: '138 0013 8000' } },
  'zh-tw': { thou: ',', dec: '.', group: '3',      phone: { dial: '886', min: 9,  max: 10, example: '0912 345 678' } },
  hi:      { thou: ',', dec: '.', group: 'indian', phone: { dial: '91',  min: 10, max: 10, example: '98765 43210' } },
  id:      { thou: '.', dec: ',', group: '3',      phone: { dial: '62',  min: 9,  max: 12, example: '0812-3456-7890' } },
  ur:      { thou: ',', dec: '.', group: 'indian', phone: { dial: '92',  min: 10, max: 11, example: '0300 1234567' } },
  'pt-br': { thou: '.', dec: ',', group: '3',      phone: { dial: '55',  min: 10, max: 11, example: '(11) 91234-5678' } },
  bn:      { thou: ',', dec: '.', group: 'indian', phone: { dial: '880', min: 10, max: 11, example: '01712-345678' } },
  ru:      { thou: '\u00A0', dec: ',', group: '3', phone: { dial: '7',   min: 10, max: 11, example: '+7 912 345-67-89' } },
  am:      { thou: ',', dec: '.', group: '3',      phone: { dial: '251', min: 9,  max: 10, example: '091 234 5678' } },
  es:      { thou: '.', dec: ',', group: '3',      phone: { dial: '52',  min: 10, max: 10, example: '55 1234 5678' } },
  tl:      { thou: ',', dec: '.', group: '3',      phone: { dial: '63',  min: 10, max: 11, example: '0917 123 4567' } },
  ar:      { thou: ',', dec: '.', group: '3',      phone: { dial: '20',  min: 9,  max: 10, example: '010 1234 5678' } },
  vi:      { thou: '.', dec: ',', group: '3',      phone: { dial: '84',  min: 9,  max: 10, example: '0912 345 678' } },
  fa:      { thou: ',', dec: '.', group: '3',      phone: { dial: '98',  min: 10, max: 11, example: '0912 345 6789' } },
  tr:      { thou: '.', dec: ',', group: '3',      phone: { dial: '90',  min: 10, max: 11, example: '0532 123 45 67' } },
  de:      { thou: '.', dec: ',', group: '3',      phone: { dial: '49',  min: 10, max: 11, example: '0151 23456789' } },
  th:      { thou: ',', dec: '.', group: '3',      phone: { dial: '66',  min: 9,  max: 10, example: '081 234 5678' } },
  fr:      { thou: '\u202F', dec: ',', group: '3', phone: { dial: '33',  min: 9,  max: 10, example: '06 12 34 56 78' } }
};

export const REGIONAL_DEFAULT = REGIONAL.en;

export function regionFor(code) {
  return REGIONAL[code] || REGIONAL_DEFAULT;
}

/** 纯整数串按分节风格加千分位 */
export function groupDigits(intStr, group = '3', thou = ',') {
  const s = String(intStr);
  if (!/^\d+$/.test(s) || s.length <= 3) return s;
  if (group === 'indian') {
    const last3 = s.slice(-3);
    let rest = s.slice(0, -3);
    const parts = [];
    while (rest.length > 2) {
      parts.unshift(rest.slice(-2));
      rest = rest.slice(0, -2);
    }
    if (rest) parts.unshift(rest);
    return parts.join(thou) + thou + last3;
  }
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, thou);
}

/** 展示用格式化：只改显示，不改导出/复制的原始数值 */
export function formatNumber(raw, rule) {
  const r = rule || REGIONAL_DEFAULT;
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return s;
  if (!/^-?\d+(\.\d+)?$/.test(s)) return s;
  const neg = s.startsWith('-');
  const body = neg ? s.slice(1) : s;
  const [intPart, fracPart] = body.split('.');
  let out = groupDigits(intPart, r.group, r.thou);
  if (fracPart != null) out += r.dec + fracPart;
  return (neg ? '-' : '') + out;
}

/** 生成注入到 <html> 的属性串（构建期用） */
export function regionAttrs(code) {
  const r = regionFor(code);
  const p = r.phone;
  return {
    group: r.group,
    thou: r.thou,
    dec: r.dec,
    dial: p.dial,
    phoneMin: String(p.min),
    phoneMax: String(p.max),
    phoneExample: p.example
  };
}
