export interface PrayerLocationPreset {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  tzOffsetHours: number;
}

export const PRAYER_CITY_PRESETS: PrayerLocationPreset[] = [
  { id: 'kano', name: 'Kano', country: 'Nigeria', lat: 12.0022, lng: 8.592, tzOffsetHours: 1 },
  { id: 'kaduna', name: 'Kaduna', country: 'Nigeria', lat: 10.5105, lng: 7.4165, tzOffsetHours: 1 },
  { id: 'abuja', name: 'Abuja', country: 'Nigeria', lat: 9.0765, lng: 7.3986, tzOffsetHours: 1 },
  { id: 'sokoto', name: 'Sokoto', country: 'Nigeria', lat: 13.0059, lng: 5.2476, tzOffsetHours: 1 },
  { id: 'katsina', name: 'Katsina', country: 'Nigeria', lat: 12.9855, lng: 7.6171, tzOffsetHours: 1 },
  { id: 'zaria', name: 'Zaria', country: 'Nigeria', lat: 11.1113, lng: 7.7227, tzOffsetHours: 1 },
  { id: 'maiduguri', name: 'Maiduguri', country: 'Nigeria', lat: 11.8311, lng: 13.151, tzOffsetHours: 1 },
  { id: 'bauchi', name: 'Bauchi', country: 'Nigeria', lat: 10.3158, lng: 9.8442, tzOffsetHours: 1 },
  { id: 'gombe', name: 'Gombe', country: 'Nigeria', lat: 10.2897, lng: 11.1673, tzOffsetHours: 1 },
  { id: 'jos', name: 'Jos', country: 'Nigeria', lat: 9.8965, lng: 8.8583, tzOffsetHours: 1 },
  { id: 'ilorin', name: 'Ilorin', country: 'Nigeria', lat: 8.4966, lng: 4.5421, tzOffsetHours: 1 },
  { id: 'lagos', name: 'Lagos', country: 'Nigeria', lat: 6.5244, lng: 3.3792, tzOffsetHours: 1 },
  { id: 'niamey', name: 'Niamey', country: 'Niger', lat: 13.5116, lng: 2.1254, tzOffsetHours: 1 },
  { id: 'makkah', name: 'Makkah', country: 'Saudi Arabia', lat: 21.4225, lng: 39.8262, tzOffsetHours: 3 },
  { id: 'madinah', name: 'Madinah', country: 'Saudi Arabia', lat: 24.4672, lng: 39.6111, tzOffsetHours: 3 },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', lat: 30.0444, lng: 31.2357, tzOffsetHours: 2 },
  { id: 'london', name: 'London', country: 'UK', lat: 51.5074, lng: -0.1278, tzOffsetHours: 0 },
];

export type PrayerNameKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface PrayerScheduleItem {
  key: PrayerNameKey;
  hoursFloat: number;
  timeStr: string;
}

export interface DailyPrayerSchedule {
  items: PrayerScheduleItem[];
  nextPrayer: PrayerScheduleItem;
  remainingSeconds: number;
  progressPct: number;
}

const LOCATION_STORAGE_KEY = 'ht_prayer_location_v1';

export function getSavedPrayerLocation(): PrayerLocationPreset {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PrayerLocationPreset>;
      if (
        typeof parsed.lat === 'number' &&
        typeof parsed.lng === 'number' &&
        typeof parsed.name === 'string' &&
        typeof parsed.tzOffsetHours === 'number'
      ) {
        return {
          id: parsed.id || 'custom',
          name: parsed.name,
          country: parsed.country || '',
          lat: parsed.lat,
          lng: parsed.lng,
          tzOffsetHours: parsed.tzOffsetHours,
        };
      }
    }
  } catch {
    // Ignore storage read error
  }
  return PRAYER_CITY_PRESETS[0];
}

export function savePrayerLocation(loc: PrayerLocationPreset): void {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage quota error
  }
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function fixAngle(deg: number): number {
  let a = deg - 360 * Math.floor(deg / 360);
  if (a < 0) a += 360;
  return a;
}

function fixHour(hr: number): number {
  let h = hr - 24 * Math.floor(hr / 24);
  if (h < 0) h += 24;
  return h;
}

function julianDay(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqTime: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * Math.sin(g * D2R) + 0.02 * Math.sin(2 * g * D2R));
  const e = 23.439 - 0.00000036 * D;

  const raRad = Math.atan2(Math.cos(e * D2R) * Math.sin(L * D2R), Math.cos(L * D2R));
  const raHours = fixHour((raRad * R2D) / 15);
  const decl = Math.asin(Math.sin(e * D2R) * Math.sin(L * D2R)) * R2D;
  const eqTime = q / 15 - raHours;
  return { decl, eqTime };
}

function sunAngleTime(jd: number, lat: number, angleDeg: number, isMorning: boolean): number {
  const { decl } = sunPosition(jd);
  const noon = midDay(jd);
  const num = -Math.sin(angleDeg * D2R) - Math.sin(lat * D2R) * Math.sin(decl * D2R);
  const den = Math.cos(lat * D2R) * Math.cos(decl * D2R);
  const ratio = Math.max(-1, Math.min(1, num / den));
  const t = (Math.acos(ratio) * R2D) / 15;
  return noon + (isMorning ? -t : t);
}

function midDay(jd: number): number {
  const { eqTime } = sunPosition(jd);
  return fixHour(12 - eqTime);
}

function asrTime(jd: number, lat: number, factor = 1): number {
  const { decl } = sunPosition(jd);
  const noon = midDay(jd);
  const angleRad = -Math.atan(1 / (factor + Math.tan(Math.abs(lat - decl) * D2R)));
  const num = Math.sin(angleRad) - Math.sin(lat * D2R) * Math.sin(decl * D2R);
  const den = Math.cos(lat * D2R) * Math.cos(decl * D2R);
  const ratio = Math.max(-1, Math.min(1, num / den));
  const t = (Math.acos(ratio) * R2D) / 15;
  return noon + t;
}

export function formatPrayerHours(hoursFloat: number): string {
  const hNorm = fixHour(hoursFloat);
  const totalMinutes = Math.round(hNorm * 60);
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function calculatePrayerSchedule(
  loc: PrayerLocationPreset,
  now = new Date()
): DailyPrayerSchedule {
  const jdBase = julianDay(now.getFullYear(), now.getMonth() + 1, now.getDate()) - loc.lng / (15 * 24);
  const offset = loc.tzOffsetHours - loc.lng / 15;

  const rawFajr = sunAngleTime(jdBase + 5 / 24, loc.lat, 18, true) + offset;
  const rawSunrise = sunAngleTime(jdBase + 6 / 24, loc.lat, 0.833, true) + offset;
  const rawDhuhr = midDay(jdBase + 12 / 24) + offset + 1 / 60; // +1 min safety
  const rawAsr = asrTime(jdBase + 15 / 24, loc.lat, 1) + offset;
  const rawMaghrib = sunAngleTime(jdBase + 18 / 24, loc.lat, 0.833, false) + offset;
  const rawIsha = sunAngleTime(jdBase + 19 / 24, loc.lat, 17, false) + offset;

  const items: PrayerScheduleItem[] = [
    { key: 'fajr', hoursFloat: rawFajr, timeStr: formatPrayerHours(rawFajr) },
    { key: 'sunrise', hoursFloat: rawSunrise, timeStr: formatPrayerHours(rawSunrise) },
    { key: 'dhuhr', hoursFloat: rawDhuhr, timeStr: formatPrayerHours(rawDhuhr) },
    { key: 'asr', hoursFloat: rawAsr, timeStr: formatPrayerHours(rawAsr) },
    { key: 'maghrib', hoursFloat: rawMaghrib, timeStr: formatPrayerHours(rawMaghrib) },
    { key: 'isha', hoursFloat: rawIsha, timeStr: formatPrayerHours(rawIsha) },
  ];

  // Current time in target location's timezone
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const cityNow = new Date(utcMs + loc.tzOffsetHours * 3600000);
  const nowHours =
    cityNow.getHours() + cityNow.getMinutes() / 60 + cityNow.getSeconds() / 3600;

  let nextIdx = items.findIndex((p) => p.hoursFloat > nowHours);
  let remainingHours: number;
  let prevHours: number;
  let targetHours: number;

  if (nextIdx === -1) {
    // Next prayer is tomorrow's Fajr
    nextIdx = 0;
    targetHours = items[0].hoursFloat + 24;
    prevHours = items[items.length - 1].hoursFloat;
    remainingHours = targetHours - nowHours;
  } else {
    targetHours = items[nextIdx].hoursFloat;
    prevHours = nextIdx === 0 ? items[items.length - 1].hoursFloat - 24 : items[nextIdx - 1].hoursFloat;
    remainingHours = targetHours - nowHours;
  }

  const remainingSeconds = Math.max(0, Math.floor(remainingHours * 3600));
  const windowTotal = Math.max(0.1, targetHours - prevHours);
  const elapsed = Math.max(0, nowHours - prevHours);
  const progressPct = Math.min(100, Math.max(0, Math.round((elapsed / windowTotal) * 100)));

  return {
    items,
    nextPrayer: items[nextIdx],
    remainingSeconds,
    progressPct,
  };
}

export function calculateQiblaBearing(lat: number, lng: number): number {
  const kabahLat = 21.4225 * D2R;
  const kabahLng = 39.8262 * D2R;
  const userLat = lat * D2R;
  const userLng = lng * D2R;
  const dLng = kabahLng - userLng;

  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kabahLat) - Math.sin(userLat) * Math.cos(dLng);
  return Math.round(fixAngle(Math.atan2(y, x) * R2D));
}

export function getCardinalDirection(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export function getHijriDateFormatted(lang: 'en' | 'ha' | 'ar', date = new Date()): string {
  try {
    const locale = lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura' : 'en-u-ca-islamic-umalqura';
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('en-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
    } catch {
      return date.toDateString();
    }
  }
}

export function formatCountdownHMS(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
