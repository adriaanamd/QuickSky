import { useState, useEffect, useMemo, useRef, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import InstallButton from '@/components/InstallButton';
import { WeatherParticles, type WeatherAtmosphere } from '@/components/WeatherParticles';
import {
  Cloud,
  Sun,
  CloudRain,
  CloudLightning,
  CloudSnow,
  CloudFog,
  MapPin,
  Search,
  Wind,
  Droplets,
  Eye,
  Gauge,
  Sunrise,
  Sunset,
  RefreshCw,
} from 'lucide-react';
import {
  weatherService,
  type WeatherData,
  type ForecastData,
  type AirQualityData,
  type LocationData,
  type OneCallHourly,
  type OneCallAlert,
} from '@/services/weatherService';

const WeatherApp = () => {
  const [currentWeather, setCurrentWeather] = useState<WeatherData | null>(null);
  const [forecast, setForecast] = useState<ForecastData | null>(null);
  const [airQuality, setAirQuality] = useState<AirQualityData | null>(null);
  const [oneCallHourly24, setOneCallHourly24] = useState<OneCallHourly[] | null>(null);
  const [govAlerts, setGovAlerts] = useState<OneCallAlert[] | null>(null);
  const [uvIndex, setUvIndex] = useState<number | null>(null);
  const [historicalUV, setHistoricalUV] = useState<Array<{ dt: number; uvi?: number }>>([]);
  const [loadingHistoricalUV, setLoadingHistoricalUV] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationData[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { toast } = useToast();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const skipNextSearchRef = useRef(false);

  // Derive weather visual theme & particle atmosphere from live conditions
  const { weatherBackground, weatherAtmosphere, rainIntensity } = useMemo((): {
    weatherBackground: string;
    weatherAtmosphere: WeatherAtmosphere;
    rainIntensity: 'light' | 'moderate' | 'heavy';
  } => {
    if (!currentWeather) {
      return {
        weatherBackground: 'weather-clear-night',
        weatherAtmosphere: 'clear-night',
        rainIntensity: 'moderate',
      };
    }

    const weatherMain = currentWeather.weather[0]?.main.toLowerCase() ?? '';
    const weatherDesc = currentWeather.weather[0]?.description.toLowerCase() ?? '';
    const weatherId = currentWeather.weather[0]?.id ?? 800;
    const windSpeed = currentWeather.wind?.speed ?? 0;
    const isDay =
      Date.now() / 1000 > currentWeather.sys.sunrise &&
      Date.now() / 1000 < currentWeather.sys.sunset;

    const isTyphoonOrStorm =
      weatherMain === 'thunderstorm' ||
      weatherMain === 'squall' ||
      weatherMain === 'tornado' ||
      weatherDesc.includes('typhoon') ||
      weatherDesc.includes('hurricane') ||
      weatherDesc.includes('storm') ||
      (weatherMain === 'rain' && windSpeed >= 14);

    if (isTyphoonOrStorm) {
      return {
        weatherBackground: 'weather-stormy',
        weatherAtmosphere: 'stormy',
        rainIntensity: 'heavy',
      };
    }

    if (weatherMain === 'rain' || weatherMain === 'drizzle') {
      const isLight = weatherMain === 'drizzle' || weatherDesc.includes('light');
      const isHeavy = weatherDesc.includes('heavy') || weatherDesc.includes('extreme') || weatherId >= 502;
      return {
        weatherBackground: 'weather-rainy',
        weatherAtmosphere: 'rainy',
        rainIntensity: isHeavy ? 'heavy' : isLight ? 'light' : 'moderate',
      };
    }

    if (weatherMain === 'snow') {
      return {
        weatherBackground: 'weather-cloudy',
        weatherAtmosphere: 'snow',
        rainIntensity: 'moderate',
      };
    }

    if (
      weatherMain === 'mist' ||
      weatherMain === 'fog' ||
      weatherMain === 'haze' ||
      weatherMain === 'smoke' ||
      weatherMain === 'dust'
    ) {
      return {
        weatherBackground: 'weather-cloudy',
        weatherAtmosphere: 'fog',
        rainIntensity: 'moderate',
      };
    }

    if (weatherMain === 'clouds') {
      return {
        weatherBackground: 'weather-cloudy',
        weatherAtmosphere: 'cloudy',
        rainIntensity: 'moderate',
      };
    }

    if (weatherMain === 'clear') {
      return {
        weatherBackground: isDay ? 'weather-sunny' : 'weather-clear-night',
        weatherAtmosphere: isDay ? 'sunny' : 'clear-night',
        rainIntensity: 'moderate',
      };
    }

    return {
      weatherBackground: isDay ? 'weather-sunny' : 'weather-clear-night',
      weatherAtmosphere: isDay ? 'sunny' : 'clear-night',
      rainIntensity: 'moderate',
    };
  }, [currentWeather]);

  // Get restrained weather icon component
  const getWeatherIcon = (weatherMain: string, size: number = 20, className?: string) => {
    const iconClass = className ?? 'text-foreground/65';
    const iconProps = { size, strokeWidth: 1.6, className: iconClass };

    switch (weatherMain.toLowerCase()) {
      case 'clear':
        return <Sun {...iconProps} />;
      case 'clouds':
        return <Cloud {...iconProps} />;
      case 'rain':
      case 'drizzle':
        return <CloudRain {...iconProps} />;
      case 'thunderstorm':
      case 'squall':
      case 'tornado':
        return <CloudLightning {...iconProps} />;
      case 'snow':
        return <CloudSnow {...iconProps} />;
      case 'mist':
      case 'fog':
      case 'haze':
        return <CloudFog {...iconProps} />;
      default:
        return <Cloud {...iconProps} />;
    }
  };

  // Get AQI description
  const getAQIDescription = (aqi: number) => {
    switch (aqi) {
      case 1:
        return { text: 'Good', color: 'bg-emerald-400/80' };
      case 2:
        return { text: 'Fair', color: 'bg-amber-300/80' };
      case 3:
        return { text: 'Moderate', color: 'bg-orange-400/80' };
      case 4:
        return { text: 'Poor', color: 'bg-rose-400/80' };
      case 5:
        return { text: 'Very Poor', color: 'bg-purple-400/80' };
      default:
        return { text: 'Unknown', color: 'bg-zinc-400/80' };
    }
  };

  // Load weather data for coordinates
  const loadWeatherData = useCallback(
    async (lat: number, lon: number) => {
      setLoading(true);
      try {
        const [weatherData, forecastData, airQualityData] = await Promise.all([
          weatherService.getCurrentWeather(lat, lon),
          weatherService.getForecast(lat, lon),
          weatherService.getAirQuality(lat, lon),
        ]);

        setCurrentWeather(weatherData);
        setForecast(forecastData);
        setAirQuality(airQualityData);

        try {
          const oneCall = await weatherService.getOneCall(lat, lon);
          if (oneCall) {
            const hourlyArr = (oneCall.hourly || []).slice(0, 8) as OneCallHourly[];
            setOneCallHourly24(hourlyArr && hourlyArr.length ? hourlyArr : null);
            setGovAlerts(oneCall.alerts && oneCall.alerts.length ? oneCall.alerts : null);
            try {
              const u = await weatherService.getUV(lat, lon);
              setUvIndex(u);
            } catch {
              const current = (oneCall as { current?: { uvi?: number } }).current;
              setUvIndex(current?.uvi ?? null);
            }
          } else {
            try {
              const hourly = await weatherService.getHourly24(lat, lon);
              if (hourly && hourly.length) {
                setOneCallHourly24(hourly);
              } else if (forecastData && forecastData.list && forecastData.list.length) {
                const derived = forecastData.list.slice(0, 8).map((f) => ({
                  dt: f.dt,
                  temp: f.main.temp,
                  feels_like: f.main.feels_like,
                  pressure: f.main.pressure,
                  humidity: f.main.humidity,
                  dew_point: 0,
                  clouds: f.clouds.all,
                  visibility: f.visibility,
                  wind_speed: f.wind.speed,
                  wind_deg: f.wind.deg,
                  weather: f.weather,
                  pop: f.pop,
                }));
                setOneCallHourly24(derived as OneCallHourly[]);
              } else {
                setOneCallHourly24(null);
              }
            } catch (e) {
              console.warn('OneCall hourly fetch failed (fallback)', e);
              setOneCallHourly24(null);
            }

            try {
              const alerts = await weatherService.getGovernmentAlerts(lat, lon);
              setGovAlerts(alerts);
            } catch (e) {
              console.warn('OneCall alerts fetch failed (fallback)', e);
              setGovAlerts(null);
            }

            setUvIndex(null);
          }
        } catch (e) {
          console.warn('OneCall request error', e);
          if (forecastData && forecastData.list && forecastData.list.length) {
            const derived = forecastData.list.slice(0, 8).map((f) => ({
              dt: f.dt,
              temp: f.main.temp,
              feels_like: f.main.feels_like,
              pressure: f.main.pressure,
              humidity: f.main.humidity,
              dew_point: 0,
              clouds: f.clouds.all,
              visibility: f.visibility,
              wind_speed: f.wind.speed,
              wind_deg: f.wind.deg,
              weather: f.weather,
              pop: f.pop,
            }));
            setOneCallHourly24(derived as OneCallHourly[]);
          } else {
            setOneCallHourly24(null);
          }

          try {
            const alerts = await weatherService.getGovernmentAlerts(lat, lon);
            setGovAlerts(alerts);
          } catch {
            setGovAlerts(null);
          }

          setUvIndex(null);
        }

        toast({
          title: 'Weather updated',
          description: `Weather data loaded for ${weatherData.name}`,
        });
      } catch (error) {
        console.error('Error loading weather data:', error);
        toast({
          title: 'Error',
          description: 'Failed to load weather data. Please try again.',
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Get current location weather
  const getCurrentLocationWeather = useCallback(async () => {
    try {
      setLoading(true);
      const position = await weatherService.getCurrentPosition();
      await loadWeatherData(position.lat, position.lon);
    } catch (error) {
      console.error('Error getting current location:', error);
      toast({
        title: 'Location Error',
        description: 'Could not get your location. Please search for a city instead.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [loadWeatherData, toast]);

  // Search locations
  const handleSearch = async (query: string) => {
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      const results = await weatherService.searchLocations(query);
      setSearchResults(results);
    } catch (error) {
      console.error('Error searching locations:', error);
    }
  };

  // Select location from search results
  const selectLocation = async (location: LocationData) => {
    skipNextSearchRef.current = true;
    setSearchQuery(`${location.name}, ${location.country}`);
    setSearchResults([]);
    await loadWeatherData(location.lat, location.lon);
  };

  // Refresh weather data
  const refreshWeather = async () => {
    if (!currentWeather) return;

    setRefreshing(true);
    await loadWeatherData(currentWeather.coord.lat, currentWeather.coord.lon);
    setRefreshing(false);
  };

  // Format temperature
  const formatTemp = (temp: number) => Math.round(temp);

  // Format date
  const formatDate = (timestamp: number) => {
    return new Date(timestamp * 1000).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  // Load current location weather on mount
  useEffect(() => {
    getCurrentLocationWeather();
  }, [getCurrentLocationWeather]);

  // Portal component for search results
  function SearchResultsPortal({
    containerSelector,
    results,
    onSelect,
    onClose,
  }: {
    containerSelector: () => HTMLDivElement | null;
    results: LocationData[];
    onSelect: (loc: LocationData) => void;
    onClose?: () => void;
  }) {
    const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
    const portalRef = useRef<HTMLDivElement | null>(null);

    useLayoutEffect(() => {
      const update = () => {
        const el = containerSelector();
        if (!el) return setPos(null);
        const rect = el.getBoundingClientRect();
        setPos({
          left: rect.left + window.scrollX,
          top: rect.bottom + window.scrollY + 6,
          width: rect.width,
        });
      };

      update();
      window.addEventListener('resize', update);
      window.addEventListener('scroll', update, true);
      return () => {
        window.removeEventListener('resize', update);
        window.removeEventListener('scroll', update, true);
      };
    }, [containerSelector, results]);

    useEffect(() => {
      const handleKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && onClose) onClose();
      };

      const handleDown = (ev: MouseEvent) => {
        const portalEl = portalRef.current;
        if (!portalEl) return;
        const target = ev.target as Node;
        if (!portalEl.contains(target) && !containerSelector()?.contains(target)) {
          if (onClose) onClose();
        }
      };

      document.addEventListener('keydown', handleKey);
      document.addEventListener('mousedown', handleDown);
      return () => {
        document.removeEventListener('keydown', handleKey);
        document.removeEventListener('mousedown', handleDown);
      };
    }, [onClose, containerSelector]);

    if (!pos) return null;

    return createPortal(
      <div
        ref={portalRef}
        style={{ position: 'absolute', left: pos.left, top: pos.top, width: pos.width, zIndex: 2147483647 }}
      >
        <div className="glass-card rounded-xl overflow-hidden shadow-2xl">
          {results.map((location, index) => (
            <button
              key={index}
              onClick={() => onSelect(location)}
              className="w-full text-left px-4 py-2.5 hover:bg-white/[0.06] transition-colors text-foreground/90 border-b border-white/[0.04] last:border-b-0"
            >
              <div className="text-sm font-medium">{location.name}</div>
              <div className="text-xs text-muted-foreground">
                {location.state && `${location.state}, `}
                {location.country}
              </div>
            </button>
          ))}
        </div>
      </div>,
      document.body
    );
  }

  // Search debounce
  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const timeoutId = setTimeout(() => {
      handleSearch(searchQuery);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  // Suppress unused govAlerts lint if alerts card isn't rendered
  void govAlerts;

  return (
    <div className={`min-h-screen relative overflow-x-hidden transition-weather ${weatherBackground}`}>
      {/* Weather particle & atmospheric backdrop */}
      <WeatherParticles
        atmosphere={weatherAtmosphere}
        windSpeed={currentWeather?.wind?.speed ?? 4}
        intensity={rainIntensity}
      />

      <div className="relative z-20">
        <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 max-w-5xl">
          {/* Quiet Top Controls (app name removed) */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between mb-8">
            <div className="relative flex-1 sm:max-w-xs" ref={containerRef}>
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/80 w-4 h-4 pointer-events-none z-10" />
              <Input
                placeholder="Search city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-4 glass-card text-sm text-foreground placeholder:text-muted-foreground/70 w-full rounded-full h-10 focus-visible:ring-1 focus-visible:ring-white/20 focus-visible:ring-offset-0"
              />

              {searchResults.length > 0 && (
                <SearchResultsPortal
                  containerSelector={() => containerRef.current}
                  results={searchResults}
                  onSelect={selectLocation}
                  onClose={() => setSearchResults([])}
                />
              )}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <Button
                onClick={getCurrentLocationWeather}
                variant="secondary"
                size="sm"
                disabled={loading}
                className="glass-card hover:bg-white/[0.08] text-foreground/80 text-xs font-medium h-9 px-3.5 rounded-full border-white/[0.08]"
              >
                <MapPin className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                Current Location
              </Button>

              <Button
                onClick={refreshWeather}
                variant="secondary"
                size="sm"
                disabled={refreshing || !currentWeather}
                aria-label="Refresh weather"
                className="glass-card hover:bg-white/[0.08] text-foreground/80 h-9 w-9 p-0 rounded-full border-white/[0.08]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </Button>

              <InstallButton />
            </div>
          </div>

          {loading && !currentWeather ? (
            <div className="glass-card rounded-2xl p-10 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border border-white/20 border-t-white/70 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">Loading weather data...</p>
            </div>
          ) : currentWeather ? (
            <div className="grid gap-5">
              {/* Current Weather Hero */}
              <Card className="glass-card rounded-2xl border-0">
                <CardHeader className="pb-6 pt-7 px-6 sm:px-8">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{formatDate(currentWeather.dt)}</span>
                      </div>

                      {/* Huge Display Serif Main Heading */}
                      <h1 className="font-serif font-normal text-6xl sm:text-7xl md:text-[5.5rem] leading-[0.92] tracking-[-0.02em] text-foreground">
                        {currentWeather.name}
                        <span className="text-muted-foreground/60 text-[0.52em] ml-2.5">
                          {currentWeather.sys.country}
                        </span>
                      </h1>

                      <p className="text-sm text-muted-foreground capitalize">
                        {currentWeather.weather[0].description} · Feels like{' '}
                        <span className="text-foreground/80 tabular-nums">
                          {formatTemp(currentWeather.main.feels_like)}°C
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3.5 md:pb-1">
                      {getWeatherIcon(
                        currentWeather.weather[0].main,
                        32,
                        weatherAtmosphere === 'sunny' ? 'text-amber-300/80' : 'text-foreground/60'
                      )}
                      <div className="text-4xl sm:text-5xl font-normal tracking-tight text-foreground/90 tabular-nums">
                        {formatTemp(currentWeather.main.temp)}°C
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="px-6 sm:px-8 pb-7">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="surface-tile p-3.5 rounded-xl">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
                        <Wind className="w-3.5 h-3.5" />
                        <span>Wind</span>
                      </div>
                      <p className="text-base font-medium text-foreground/90 tabular-nums">
                        {Math.round(currentWeather.wind.speed * 3.6)} km/h
                      </p>
                    </div>

                    <div className="surface-tile p-3.5 rounded-xl">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
                        <Droplets className="w-3.5 h-3.5" />
                        <span>Humidity</span>
                      </div>
                      <p className="text-base font-medium text-foreground/90 tabular-nums">
                        {currentWeather.main.humidity}%
                      </p>
                    </div>

                    <div className="surface-tile p-3.5 rounded-xl">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
                        <Gauge className="w-3.5 h-3.5" />
                        <span>Pressure</span>
                      </div>
                      <p className="text-base font-medium text-foreground/90 tabular-nums">
                        {currentWeather.main.pressure} hPa
                      </p>
                    </div>

                    <div className="surface-tile p-3.5 rounded-xl">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Visibility</span>
                      </div>
                      <p className="text-base font-medium text-foreground/90 tabular-nums">
                        {Math.round(currentWeather.visibility / 1000)} km
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div className="surface-tile p-3.5 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Sunrise className="w-3.5 h-3.5 text-amber-300/70" />
                        <span>Sunrise</span>
                      </div>
                      <p className="text-sm font-medium text-foreground/85 tabular-nums">
                        {new Date(currentWeather.sys.sunrise * 1000).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <div className="surface-tile p-3.5 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Sunset className="w-3.5 h-3.5 text-amber-300/70" />
                        <span>Sunset</span>
                      </div>
                      <p className="text-sm font-medium text-foreground/85 tabular-nums">
                        {new Date(currentWeather.sys.sunset * 1000).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {forecast && (
                  <>
                    {/* 5-Day Forecast */}
                    <Card className="glass-card rounded-2xl border-0 w-full">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
                          5-Day Forecast
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="divide-y divide-white/[0.05]">
                          {forecast.list
                            .filter((_, index) => index % 8 === 0)
                            .slice(0, 5)
                            .map((day, index) => (
                              <div key={index} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                                <div className="flex items-center gap-3">
                                  {getWeatherIcon(day.weather[0].main, 18, 'text-muted-foreground')}
                                  <div>
                                    <p className="text-sm font-medium text-foreground/90">
                                      {formatDate(day.dt)}
                                    </p>
                                    <p className="text-xs text-muted-foreground capitalize">
                                      {day.weather[0].description}
                                    </p>
                                  </div>
                                </div>
                                <div className="text-right tabular-nums">
                                  <span className="text-sm font-medium text-foreground/90">
                                    {formatTemp(day.main.temp_max)}°
                                  </span>
                                  <span className="text-xs text-muted-foreground ml-2">
                                    {formatTemp(day.main.temp_min)}°
                                  </span>
                                </div>
                              </div>
                            ))}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Hourly 8h */}
                    <Card className="glass-card rounded-2xl border-0 w-full">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
                          Next 8 Hours
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex gap-2.5 overflow-x-auto py-1 md:grid md:grid-cols-4 md:grid-rows-2 md:gap-2.5 md:overflow-x-visible">
                          {oneCallHourly24 && oneCallHourly24.length ? (
                            oneCallHourly24.map((h: OneCallHourly, i: number) => (
                              <div
                                key={i}
                                className="min-w-[96px] flex-shrink-0 surface-tile p-3 rounded-xl text-center md:min-w-0 md:w-full md:h-28 flex flex-col items-center justify-center"
                              >
                                <div className="text-xs text-muted-foreground mb-1">
                                  {new Date(h.dt * 1000).toLocaleTimeString([], { hour: '2-digit' })}
                                </div>
                                <div className="text-xl md:text-2xl font-medium text-foreground/90 tabular-nums">
                                  {Math.round(h.temp)}°
                                </div>
                                <div className="text-xs text-muted-foreground capitalize mt-1">
                                  {h.weather?.[0]?.main}
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="text-xs text-muted-foreground">Hourly data not available</div>
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    {/* UV Index */}
                    <Card className="glass-card rounded-2xl border-0 w-full">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
                          UV Index
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {uvIndex !== null ? (
                          <div className="space-y-3">
                            <div className="flex items-center gap-4">
                              <div className="flex flex-col items-center justify-center">
                                <div
                                  className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-medium text-background tabular-nums ${
                                    uvIndex < 3
                                      ? 'bg-emerald-400/85'
                                      : uvIndex < 6
                                        ? 'bg-amber-300/85'
                                        : uvIndex < 8
                                          ? 'bg-orange-400/85'
                                          : uvIndex < 11
                                            ? 'bg-rose-400/85'
                                            : 'bg-purple-400/85'
                                  }`}
                                >
                                  {uvIndex}
                                </div>
                                <div className="text-xs text-muted-foreground mt-1.5">
                                  {uvIndex < 3
                                    ? 'Low'
                                    : uvIndex < 6
                                      ? 'Moderate'
                                      : uvIndex < 8
                                        ? 'High'
                                        : uvIndex < 11
                                          ? 'Very High'
                                          : 'Extreme'}
                                </div>
                              </div>

                              <div className="text-xs leading-relaxed text-muted-foreground">
                                UV index measures the intensity of ultraviolet radiation from the sun. Take sun protection precautions when levels are high.
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                className="surface-tile hover:bg-white/[0.08] text-foreground/80 text-xs h-8 rounded-lg"
                                onClick={async () => {
                                  if (!currentWeather) return;
                                  setLoadingHistoricalUV(true);
                                  const lat = currentWeather.coord.lat;
                                  const lon = currentWeather.coord.lon;
                                  const ts = Math.floor(Date.now() / 1000) - 86400;
                                  const arr = await weatherService.getHistoricalUVRange(lat, lon, ts);
                                  setHistoricalUV(arr);
                                  setLoadingHistoricalUV(false);
                                }}
                              >
                                {loadingHistoricalUV ? 'Loading...' : 'Show last 24h'}
                              </Button>

                              {historicalUV && historicalUV.length > 0 && (
                                <div className="flex gap-2 overflow-x-auto py-1">
                                  {historicalUV.map((h) => (
                                    <div key={h.dt} className="surface-tile p-2 rounded-md text-center min-w-[64px]">
                                      <div className="text-[11px] text-muted-foreground">
                                        {new Date(h.dt * 1000).toLocaleTimeString([], { hour: '2-digit' })}
                                      </div>
                                      <div className="text-xs font-medium text-foreground/90 tabular-nums">
                                        {typeof h.uvi === 'number' ? h.uvi : '-'}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-muted-foreground">UV data not available</div>
                        )}
                      </CardContent>
                    </Card>
                  </>
                )}

                {/* Air Quality */}
                {airQuality && (
                  <Card className="glass-card rounded-2xl border-0">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        Air Quality
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-2.5 h-2.5 rounded-full ${getAQIDescription(airQuality.list[0].main.aqi).color}`}
                            />
                            <Badge variant="secondary" className="surface-tile text-foreground/85 font-normal text-xs">
                              {getAQIDescription(airQuality.list[0].main.aqi).text}
                            </Badge>
                          </div>
                          <span className="text-lg font-medium text-foreground/90 tabular-nums">
                            AQI {airQuality.list[0].main.aqi}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="surface-tile p-3 rounded-xl">
                            <p className="text-xs text-muted-foreground">PM2.5</p>
                            <p className="text-sm font-medium text-foreground/90 tabular-nums mt-0.5">
                              {airQuality.list[0].components.pm2_5.toFixed(1)}
                            </p>
                          </div>
                          <div className="surface-tile p-3 rounded-xl">
                            <p className="text-xs text-muted-foreground">PM10</p>
                            <p className="text-sm font-medium text-foreground/90 tabular-nums mt-0.5">
                              {airQuality.list[0].components.pm10.toFixed(1)}
                            </p>
                          </div>
                          <div className="surface-tile p-3 rounded-xl">
                            <p className="text-xs text-muted-foreground">O₃</p>
                            <p className="text-sm font-medium text-foreground/90 tabular-nums mt-0.5">
                              {airQuality.list[0].components.o3.toFixed(1)}
                            </p>
                          </div>
                          <div className="surface-tile p-3 rounded-xl">
                            <p className="text-xs text-muted-foreground">NO₂</p>
                            <p className="text-sm font-medium text-foreground/90 tabular-nums mt-0.5">
                              {airQuality.list[0].components.no2.toFixed(1)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          ) : (
            <div className="glass-card rounded-2xl p-10 text-center space-y-4">
              <h1 className="font-serif font-normal text-4xl sm:text-5xl text-foreground">
                Search a city to begin
              </h1>
              <p className="text-sm text-muted-foreground">No weather data available</p>
              <Button
                onClick={getCurrentLocationWeather}
                variant="secondary"
                className="surface-tile hover:bg-white/[0.08] text-foreground/90 text-xs rounded-full px-5"
              >
                <MapPin className="w-3.5 h-3.5 mr-2" />
                Get Weather for Current Location
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WeatherApp;
