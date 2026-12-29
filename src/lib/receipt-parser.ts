/**
 * Deterministic receipt parser for structured watch battery service receipts.
 *
 * Handles:
 *   - "Battery change <battery_number>" followed by watch brand/model line
 *   - Common variations ("Battery replacement", "Watch battery", "Batt")
 *   - Optional inline or next-line prices (e.g. "$15.00")
 *   - Common receipt date formats -> normalized YYYY-MM-DD for <input type="date">
 */

export interface ParsedItem {
    watchModel: string;
    batteryModelNo: string;
    price: string;
}

export interface ParsedReceipt {
    serviceDate: string | null;
    items: ParsedItem[];
    rawText: string;
}

const BATTERY_LINE_REGEX = /(?:battery\s+(?:change|replacement|service)|watch\s+battery|batt(?:ery)?\.?)\s*[:\-]?\s*(.*)/i;
const BATTERY_CODE_REGEX = /\b((?:SR|LR|CR|AG|MT)\d{2,4}[A-Z]{0,2}|3[0-9]{2}|2016|2025|2032|1616|1620|1632)\b/i;
const PRICE_REGEX = /(?:\$|CAD\s*|USD\s*)(\d{1,4}\.\d{2})\b|\b(\d{1,4}\.\d{2})\b/i;
const IGNORE_MODEL_REGEX = /^(?:sub\s*total|total|tax|hst|gst|pst|visa|mastercard|debit|cash|change|thank\s+you|receipt|invoice|qty|price|amount|date|time|tel|phone|www\.|http)/i;

const MONTH_MAP: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

function toIsoDate(year: number, month: number, day: number): string | null {
    if (year < 100) year += 2000;
    if (year < 2000 || year > 2100) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function extractDateFromText(area: string): string | null {
    // YYYY-MM-DD or YYYY/MM/DD
    const ymd = area.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
    if (ymd) {
        return toIsoDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
    }

    // DD MMM YYYY (e.g. 19 Feb 2026)
    const dmyText = area.match(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?\s+(\d{4})\b/i);
    if (dmyText) {
        const month = Number(MONTH_MAP[dmyText[2].slice(0, 3).toLowerCase()]);
        return toIsoDate(Number(dmyText[3]), month, Number(dmyText[1]));
    }

    // MMM DD, YYYY (e.g. Feb 19, 2026)
    const mdyText = area.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/i);
    if (mdyText) {
        const month = Number(MONTH_MAP[mdyText[1].slice(0, 3).toLowerCase()]);
        return toIsoDate(Number(mdyText[3]), month, Number(mdyText[2]));
    }

    // Numeric slash/dash date: DD/MM/YYYY or MM/DD/YYYY
    const slash = area.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
    if (slash) {
        const a = Number(slash[1]);
        const b = Number(slash[2]);
        const y = Number(slash[3]);
        // Disambiguate when one side > 12; otherwise default to MM/DD/YYYY (North America)
        if (a > 12 && b <= 12) return toIsoDate(y, b, a);
        return toIsoDate(y, a, b);
    }

    return null;
}

function extractServiceDate(text: string): string | null {
    const lines = text.split(/\r?\n/);
    const header = lines.slice(0, 12).join('\n');
    return extractDateFromText(header) || extractDateFromText(text);
}

function extractPrice(line: string): string {
    const match = line.match(PRICE_REGEX);
    return match ? (match[1] || match[2] || '') : '';
}

function stripPrice(line: string): string {
    return line
        .replace(/(?:\$|CAD\s*|USD\s*)?\b\d{1,4}\.\d{2}\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractItems(text: string): ParsedItem[] {
    const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    const items: ParsedItem[] = [];
    const consumed = new Set<number>();

    for (let i = 0; i < lines.length; i++) {
        if (consumed.has(i)) continue;
        const match = lines[i].match(BATTERY_LINE_REGEX);
        if (!match) continue;

        let remainder = stripPrice(match[1] || '');
        let price = extractPrice(lines[i]);
        let batteryModelNo = '';

        const codeMatch = remainder.match(BATTERY_CODE_REGEX);
        if (codeMatch) {
            batteryModelNo = codeMatch[1].toUpperCase();
        } else if (remainder) {
            // Keep existing spec rule: text right after "Battery change" is the battery number
            batteryModelNo = remainder.replace(/^[:\-#\s]+/, '').trim();
        }

        // Look ahead 1-2 lines for watch brand/model, battery code (if missing), and price (if missing)
        let watchModel = '';
        for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
            const nextLine = lines[j];
            if (BATTERY_LINE_REGEX.test(nextLine)) break;
            if (IGNORE_MODEL_REGEX.test(nextLine)) break;

            const nextPrice = extractPrice(nextLine);
            const cleanedNext = stripPrice(nextLine);

            if (!price && nextPrice && !cleanedNext) {
                price = nextPrice;
                consumed.add(j);
                continue;
            }

            if (!batteryModelNo) {
                const nextCode = cleanedNext.match(BATTERY_CODE_REGEX);
                if (nextCode) {
                    batteryModelNo = nextCode[1].toUpperCase();
                }
            }

            if (!watchModel && cleanedNext && !/^\d+$/.test(cleanedNext)) {
                watchModel = cleanedNext;
                if (!price && nextPrice) price = nextPrice;
                consumed.add(j);
                continue;
            }

            if (!price && nextPrice) {
                price = nextPrice;
                consumed.add(j);
            }
        }

        if (watchModel || batteryModelNo || price) {
            items.push({ watchModel, batteryModelNo, price });
        }
    }

    return items;
}

export function parseReceipt(rawText: string): ParsedReceipt {
    return {
        serviceDate: extractServiceDate(rawText),
        items: extractItems(rawText),
        rawText,
    };
}
