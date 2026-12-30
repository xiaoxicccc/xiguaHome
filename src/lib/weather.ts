/** 个人主页天气：优先浏览器定位（精确到区县），定位不可用时由服务端按 IP 定位 */

export interface WeatherInfo {
  city: string;
  text: string;
  temperature: number;
  windDirection: string;
  windPower: number;
}

interface CachedWeather {
  savedAt: number;
  info: WeatherInfo;
}

interface Coords {
  latitude: number;
  longitude: number;
}

// 定位与归属地接口调整过，换 key 清掉旧缓存，避免继续展示之前的错误城市
const CACHE_KEY = "haidou:profile:weather:v4";
const CACHE_TTL = 12 * 60 * 60 * 1000;

/** 请求浏览器定位；用户拒绝、超时或设备不支持时返回 null，交给服务端按 IP 定位 */
function getBrowserCoords(): Promise<Coords | null> {
  if (!("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 30 * 60 * 1000 },
    );
  });
}

export async function fetchWeather(): Promise<WeatherInfo> {
  const cached = localStorage.getItem(CACHE_KEY);
  if (cached) {
    const parsed = JSON.parse(cached) as CachedWeather;
    if (Date.now() - parsed.savedAt < CACHE_TTL) return parsed.info;
  }

  const coords = await getBrowserCoords();
  const query = coords ? `?lat=${coords.latitude}&lon=${coords.longitude}` : "";
  const res = await fetch(`/api/weather${query}`, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error("天气获取失败");
  const info = (await res.json()) as WeatherInfo;
  localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), info } satisfies CachedWeather));
  return info;
}
