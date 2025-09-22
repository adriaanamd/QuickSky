// Prefer API key from environment for production (Vite uses VITE_ prefix), fall back to the
// existing hard-coded value for local development if not provided.
const API_KEY = (import.meta.env.VITE_OPENWEATHER_API_KEY as string) || 'a8bd9f3a9150511a5290e28d6cfad47a';
const BASE_URL = 'https://api.openweathermap.org/data/2.5';
// One Call API v3 uses a different base path. Use it for OneCall requests (current/uvi, hourly, alerts).
const ONECALL_URL = 'https://api.openweathermap.org/data/3.0';
const GEO_URL = 'https://api.openweathermap.org/geo/1.0';

export interface WeatherData {
  coord: {
    lon: number;
    lat: number;
  };
  weather: Array<{
    id: number;
    main: string;
    description: string;
    icon: string;
  }>;
  base: string;
  main: {
    temp: number;
    feels_like: number;
    temp_min: number;
    temp_max: number;
    pressure: number;
    humidity: number;
    sea_level?: number;
    grnd_level?: number;
  };
  visibility: number;
  wind: {
    speed: number;
    deg: number;
    gust?: number;
  };
  clouds: {
    all: number;
  };
  dt: number;
  sys: {
    type?: number;
    id?: number;
    country: string;
    sunrise: number;
    sunset: number;
  };
  timezone: number;
  id: number;
  name: string;
  cod: number;
}

export interface ForecastData {
  cod: string;
  message: number;
  cnt: number;
  list: Array<{
    dt: number;
    main: {
      temp: number;
      feels_like: number;
      temp_min: number;
      temp_max: number;
      pressure: number;
      sea_level: number;
      grnd_level: number;
      humidity: number;
      temp_kf: number;
    };
    weather: Array<{
      id: number;
      main: string;
      description: string;
      icon: string;
    }>;
    clouds: {
      all: number;
    };
    wind: {
      speed: number;
      deg: number;
      gust?: number;
    };
    visibility: number;
    pop: number;
    rain?: {
      '3h': number;
    };
    snow?: {
      '3h': number;
    };
    sys: {
      pod: string;
    };
    dt_txt: string;
  }>;
  city: {
    id: number;
    name: string;
    coord: {
      lat: number;
      lon: number;
    };
    country: string;
    population: number;
    timezone: number;
    sunrise: number;
    sunset: number;
  };
}

export interface AirQualityData {
  coord: {
    lon: number;
    lat: number;
  };
  list: Array<{
    main: {
      aqi: number;
    };
    components: {
      co: number;
      no: number;
      no2: number;
      o3: number;
      so2: number;
      pm2_5: number;
      pm10: number;
      nh3: number;
    };
    dt: number;
  }>;
}

export interface LocationData {
  name: string;
  local_names?: Record<string, string>;
  lat: number;
  lon: number;
  country: string;
  state?: string;
}

export interface OneCallAlert {
  sender_name?: string;
  event?: string;
  start?: number;
  end?: number;
  description?: string;
  tags?: string[];
}

export interface OneCallHourly {
  dt: number;
  temp: number;
  feels_like: number;
  pressure: number;
  humidity: number;
  dew_point: number;
  clouds: number;
  visibility?: number;
  wind_speed: number;
  wind_deg: number;
  weather: Array<{ id: number; main: string; description: string; icon: string }>;
  pop?: number;
}

export interface OneCallData {
  lat: number;
  lon: number;
  timezone: string;
  timezone_offset: number;
  hourly?: OneCallHourly[];
  alerts?: OneCallAlert[];
  current?: {
    dt?: number;
    temp?: number;
    feels_like?: number;
    pressure?: number;
    humidity?: number;
    dew_point?: number;
    clouds?: number;
    visibility?: number;
    wind_speed?: number;
    wind_deg?: number;
    uvi?: number;
    weather?: Array<{ id: number; main: string; description: string; icon: string }>;
  };
}

export const weatherService = {
  async getCurrentWeather(lat: number, lon: number): Promise<WeatherData> {
    const response = await fetch(
      `${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`
    );
    if (!response.ok) {
      throw new Error('Failed to fetch weather data');
    }
    return response.json();
  },

  async getForecast(lat: number, lon: number): Promise<ForecastData> {
    const response = await fetch(
      `${BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`
    );
    if (!response.ok) {
      throw new Error('Failed to fetch forecast data');
    }
    return response.json();
  },

  async getAirQuality(lat: number, lon: number): Promise<AirQualityData> {
    const response = await fetch(
      `${BASE_URL}/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`
    );
    if (!response.ok) {
      throw new Error('Failed to fetch air quality data');
    }
    return response.json();
  },

  // OpenWeather One Call (for hourly and alerts)
  async getOneCall(lat: number, lon: number): Promise<OneCallData | null> {
    try {
        // Use One Call 3.0 endpoint which exposes `current.uvi` and newer payloads
        const response = await fetch(
          `${ONECALL_URL}/onecall?lat=${lat}&lon=${lon}&exclude=minutely&appid=${API_KEY}&units=metric`
        );

      if (!response.ok) {
        // Return null so callers can fallback instead of throwing and spamming console
        // Log a concise message for debugging (includes status)
        console.warn(`OneCall request failed: ${response.status} ${response.statusText}`);
        return null;
      }

      return response.json();
    } catch (err) {
      console.warn('OneCall fetch error', err);
      return null;
    }
  },

  // Convenience: return the current UV index (uVI) when available
  async getUV(lat: number, lon: number): Promise<number | null> {
    try {
      const data = await this.getOneCall(lat, lon);
      if (!data) return null;
      // current may be missing in some OneCall responses
      const current = (data as any).current;
      if (!current) return null;
      // uvi (sometimes spelled uvi) is expected to be a number
      return typeof current.uvi === 'number' ? current.uvi : null;
    } catch (e) {
      console.warn('getUV error', e);
      return null;
    }
  },

  // Get historical hourly UVI values for a past timestamp (timemachine).
  // This returns the hourly array from the timemachine response (which often includes uvi per hour).
  // dt must be a UNIX timestamp (seconds) in the past. Many providers limit how far back you can go.
  async getHistoricalUVRange(lat: number, lon: number, dt: number): Promise<Array<{ dt: number; uvi?: number }>> {
    try {
      const url = `${ONECALL_URL}/onecall/timemachine?lat=${lat}&lon=${lon}&dt=${dt}&appid=${API_KEY}&units=metric`;
      const res = await fetch(url);
      if (!res.ok) {
        console.warn('timemachine request failed', res.status, res.statusText);
        return [];
      }
      const data = await res.json();
      // data.hourly is an array of hourly datapoints; map to dt + uvi
      const arr = (data.hourly || []).map((h: any) => ({ dt: h.dt, uvi: typeof h.uvi === 'number' ? h.uvi : undefined }));
      return arr;
    } catch (e) {
      console.warn('getHistoricalUVRange error', e);
      return [];
    }
  },

  // Return the next 24 hourly entries (or fewer if not available)
  async getHourly24(lat: number, lon: number) {
    const data = await this.getOneCall(lat, lon);
    if (!data || !data.hourly) return [];
    return (data.hourly || []).slice(0, 24);
  },

  // Government / official alerts (OpenWeather may include 'alerts' in OneCall)
  async getGovernmentAlerts(lat: number, lon: number) {
    // Prefer OneCall alerts when available
    const data = await this.getOneCall(lat, lon);
    if (data && data.alerts && data.alerts.length) return data.alerts;

    // Fallback: fetch persisted webhook alerts from our Netlify function
    try {
      const res = await fetch('/.netlify/functions/owm-alerts');
      if (!res.ok) return [];
      type StoredAlert = { received_at: number; payload: { alert?: OneCallAlert } };
      const arr = (await res.json()) as StoredAlert[];
      // Map to OneCallAlert-like objects if possible
      return arr.map((e) => e.payload?.alert).filter((x): x is OneCallAlert => !!x);
    } catch (e) {
      return [];
    }
  },

  async searchLocations(query: string): Promise<LocationData[]> {
    if (query.length < 2) return [];
    const response = await fetch(
      `${GEO_URL}/direct?q=${encodeURIComponent(query)}&limit=5&appid=${API_KEY}`
    );
    if (!response.ok) {
      throw new Error('Failed to search locations');
    }
    return response.json();
  },

  async getCurrentPosition(): Promise<{ lat: number; lon: number }> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lon: position.coords.longitude,
          });
        },
        (error) => {
          reject(new Error('Failed to get location: ' + error.message));
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 300000, // 5 minutes
        }
      );
    });
  },
};