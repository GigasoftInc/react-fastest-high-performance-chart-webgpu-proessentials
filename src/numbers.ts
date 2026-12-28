const compact = new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 3 });

/** 260 million */
export const inWords = (value: number) => compact.format(value);

/** 2,000,000 */
export const inDigits = (value: number) => value.toLocaleString('en-US');

/** 130 or 6.9 */
export const framesText = (perSecond: number) => (perSecond < 20 ? perSecond.toFixed(1) : Math.round(perSecond).toString());
