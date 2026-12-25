export interface City {
  /** Kebab-case. */
  id: string;
  /** IANA time zone. */
  timeZone: string;
  /** Degrees, 4 decimals. */
  latitude: number;
  longitude: number;
  /** English and Arabic are required; another language may add its own. */
  name: { en: string; ar: string } & Record<string, string | undefined>;
}

function city(id: string, timeZone: string, latitude: number, longitude: number, en: string, ar: string): City {
  return { id, timeZone, latitude, longitude, name: { en, ar } };
}

/** The one list of cities the platform offers (plan C6): the weather and prayer-times location, the clock's zone, time gaps. */
export const CITIES: readonly City[] = [
  city('baghdad', 'Asia/Baghdad', 33.3152, 44.3661, 'Baghdad', 'بغداد'),
  city('basra', 'Asia/Baghdad', 30.5085, 47.7835, 'Basra', 'البصرة'),
  city('erbil', 'Asia/Baghdad', 36.1911, 44.0092, 'Erbil', 'أربيل'),
  city('najaf', 'Asia/Baghdad', 31.996, 44.314, 'Najaf', 'النجف'),
  city('karbala', 'Asia/Baghdad', 32.616, 44.0249, 'Karbala', 'كربلاء'),
  city('mosul', 'Asia/Baghdad', 36.335, 43.1189, 'Mosul', 'الموصل'),
  city('sulaymaniyah', 'Asia/Baghdad', 35.5558, 45.4351, 'Sulaymaniyah', 'السليمانية'),
  city('amman', 'Asia/Amman', 31.9454, 35.9284, 'Amman', 'عمّان'),
  city('damascus', 'Asia/Damascus', 33.5138, 36.2765, 'Damascus', 'دمشق'),
  city('beirut', 'Asia/Beirut', 33.8938, 35.5018, 'Beirut', 'بيروت'),
  city('cairo', 'Africa/Cairo', 30.0444, 31.2357, 'Cairo', 'القاهرة'),
  city('riyadh', 'Asia/Riyadh', 24.7136, 46.6753, 'Riyadh', 'الرياض'),
  city('jeddah', 'Asia/Riyadh', 21.4858, 39.1925, 'Jeddah', 'جدة'),
  city('mecca', 'Asia/Riyadh', 21.3891, 39.8579, 'Mecca', 'مكة المكرمة'),
  city('kuwait', 'Asia/Kuwait', 29.3759, 47.9774, 'Kuwait', 'الكويت'),
  city('doha', 'Asia/Qatar', 25.2854, 51.531, 'Doha', 'الدوحة'),
  city('dubai', 'Asia/Dubai', 25.2048, 55.2708, 'Dubai', 'دبي'),
  city('muscat', 'Asia/Muscat', 23.588, 58.3829, 'Muscat', 'مسقط'),
  city('manama', 'Asia/Bahrain', 26.2285, 50.586, 'Manama', 'المنامة'),
  city('tehran', 'Asia/Tehran', 35.6892, 51.389, 'Tehran', 'طهران'),
  city('istanbul', 'Europe/Istanbul', 41.0082, 28.9784, 'Istanbul', 'إسطنبول'),
  city('ankara', 'Europe/Istanbul', 39.9334, 32.8597, 'Ankara', 'أنقرة'),
  city('london', 'Europe/London', 51.5072, -0.1276, 'London', 'لندن'),
  city('paris', 'Europe/Paris', 48.8566, 2.3522, 'Paris', 'باريس'),
  city('berlin', 'Europe/Berlin', 52.52, 13.405, 'Berlin', 'برلين'),
  city('stockholm', 'Europe/Stockholm', 59.3293, 18.0686, 'Stockholm', 'ستوكهولم'),
  city('amsterdam', 'Europe/Amsterdam', 52.3676, 4.9041, 'Amsterdam', 'أمستردام'),
  city('rome', 'Europe/Rome', 41.9028, 12.4964, 'Rome', 'روما'),
  city('madrid', 'Europe/Madrid', 40.4168, -3.7038, 'Madrid', 'مدريد'),
  city('moscow', 'Europe/Moscow', 55.7558, 37.6173, 'Moscow', 'موسكو'),
  city('new-york', 'America/New_York', 40.7128, -74.006, 'New York', 'نيويورك'),
  city('toronto', 'America/Toronto', 43.6532, -79.3832, 'Toronto', 'تورنتو'),
  city('chicago', 'America/Chicago', 41.8781, -87.6298, 'Chicago', 'شيكاغو'),
  city('los-angeles', 'America/Los_Angeles', 34.0522, -118.2437, 'Los Angeles', 'لوس أنجلوس'),
  city('sydney', 'Australia/Sydney', -33.8688, 151.2093, 'Sydney', 'سيدني'),
  city('tokyo', 'Asia/Tokyo', 35.6762, 139.6503, 'Tokyo', 'طوكيو'),
  city('beijing', 'Asia/Shanghai', 39.9042, 116.4074, 'Beijing', 'بكين'),
  city('delhi', 'Asia/Kolkata', 28.6139, 77.209, 'Delhi', 'دلهي'),
  city('kuala-lumpur', 'Asia/Kuala_Lumpur', 3.139, 101.6869, 'Kuala Lumpur', 'كوالالمبور'),
  city('jakarta', 'Asia/Jakarta', -6.2088, 106.8456, 'Jakarta', 'جاكرتا'),
];
