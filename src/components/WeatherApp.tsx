import { useState, useEffect, useMemo, useRef, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import InstallButton from '@/components/InstallButton';
import { 
  Cloud, 
  Sun, 
  CloudRain, 
  Zap, 
  MapPin, 
  Search,
  Wind,
  Droplets,
  Eye,
  Gauge,
  Thermometer,
  Sunrise,
  Sunset,
  RefreshCw
} from 'lucide-react';
import { 
  weatherService, 
  type WeatherData, 
  type ForecastData, 
  type AirQualityData, 
  type LocationData,
  type OneCallHourly,
  type OneCallAlert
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
  const containerRefCurrent = () => containerRef.current;

  // Get weather background class based on conditions
  const weatherBackground = useMemo(() => {
    if (!currentWeather) return 'weather-clear-night';
    
    const weatherMain = currentWeather.weather[0]?.main.toLowerCase();
    const isDay = Date.now() / 1000 > currentWeather.sys.sunrise && Date.now() / 1000 < currentWeather.sys.sunset;
    
    switch (weatherMain) {
      case 'clear':
        return isDay ? 'weather-sunny' : 'weather-clear-night';
      case 'clouds':
        return 'weather-cloudy';
      case 'rain':
      case 'drizzle':
        return 'weather-rainy';
      case 'thunderstorm':
        return 'weather-stormy';
      case 'snow':
        return 'weather-cloudy';
      case 'mist':
      case 'fog':
      case 'haze':
        return 'weather-cloudy';
      default:
        return isDay ? 'weather-sunny' : 'weather-clear-night';
    }
  }, [currentWeather]);

  // Get weather icon component
  const getWeatherIcon = (weatherMain: string, size: number = 24) => {
    const iconProps = { size, className: "text-primary-glow" };
    
    switch (weatherMain.toLowerCase()) {
      case 'clear':
        return <Sun {...iconProps} />;
      case 'clouds':
        return <Cloud {...iconProps} />;
      case 'rain':
      case 'drizzle':
        return <CloudRain {...iconProps} />;
      case 'thunderstorm':
        return <Zap {...iconProps} />;
      default:
        return <Cloud {...iconProps} />;
    }
  };

  // Get AQI description
  const getAQIDescription = (aqi: number) => {
    switch (aqi) {
      case 1: return { text: 'Good', color: 'bg-green-500' };
      case 2: return { text: 'Fair', color: 'bg-yellow-500' };
      case 3: return { text: 'Moderate', color: 'bg-orange-500' };
      case 4: return { text: 'Poor', color: 'bg-red-500' };
      case 5: return { text: 'Very Poor', color: 'bg-purple-500' };
      default: return { text: 'Unknown', color: 'bg-gray-500' };
    }
  };

  // Load weather data for coordinates
  const loadWeatherData = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    try {
      const [weatherData, forecastData, airQualityData] = await Promise.all([
        weatherService.getCurrentWeather(lat, lon),
        weatherService.getForecast(lat, lon),
        weatherService.getAirQuality(lat, lon)
      ]);
      
      setCurrentWeather(weatherData);
      setForecast(forecastData);
      setAirQuality(airQualityData);
      // Prefer a single OneCall request and derive hourly, alerts and UV index from it.
      try {
        const oneCall = await weatherService.getOneCall(lat, lon);
        if (oneCall) {
          // hourly may be undefined — guard it
          const hourlyArr = (oneCall.hourly || []).slice(0, 8) as OneCallHourly[];
          setOneCallHourly24(hourlyArr && hourlyArr.length ? hourlyArr : null);

          setGovAlerts(oneCall.alerts && oneCall.alerts.length ? oneCall.alerts : null);
          // Use the service helper for UV for clarity (but still accept current.uvi here)
          try {
            const u = await weatherService.getUV(lat, lon);
            setUvIndex(u);
          } catch (e) {
            const current = (oneCall as any).current;
            setUvIndex(current?.uvi ?? null);
          }
        } else {
          // OneCall unavailable — fallback to prior logic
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

          // can't get UV without OneCall
          setUvIndex(null);
        }
      } catch (e) {
        console.warn('OneCall request error', e);
        // final fallback: derive from forecast and attempt stored alerts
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
        } catch (e) {
          setGovAlerts(null);
        }

        setUvIndex(null);
      }
      
      toast({
        title: "Weather updated",
        description: `Weather data loaded for ${weatherData.name}`,
      });
    } catch (error) {
      console.error('Error loading weather data:', error);
      toast({
        title: "Error",
        description: "Failed to load weather data. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Get current location weather
  const getCurrentLocationWeather = useCallback(async () => {
    try {
      setLoading(true);
      const position = await weatherService.getCurrentPosition();
      await loadWeatherData(position.lat, position.lon);
    } catch (error) {
      console.error('Error getting current location:', error);
      toast({
        title: "Location Error",
        description: "Could not get your location. Please search for a city instead.",
        variant: "destructive",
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
      day: 'numeric'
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
        setPos({ left: rect.left + window.scrollX, top: rect.bottom + window.scrollY + 6, width: rect.width });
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
        if (e.key === 'Escape') {
          if (onClose) onClose();
        }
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
      <div ref={portalRef} style={{ position: 'absolute', left: pos.left, top: pos.top, width: pos.width, zIndex: 2147483647 }}>
        <div className="bg-card border border-card-border rounded-lg shadow-2xl">
          {results.map((location, index) => (
            <button
              key={index}
              onClick={() => onSelect(location)}
              className="w-full text-left px-4 py-2 hover:bg-muted transition-colors text-card-foreground first:rounded-t-lg last:rounded-b-lg"
            >
              <div className="font-medium">{location.name}</div>
              <div className="text-sm text-muted-foreground">
                {location.state && `${location.state}, `}{location.country}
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
    const timeoutId = setTimeout(() => {
      handleSearch(searchQuery);
    }, 300);
    
    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  return (
    <div className={`min-h-screen transition-weather ${weatherBackground}`}>
      {/* Weather overlays (fog, clouds, rain) - placed behind UI */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 5 }} aria-hidden>
        {currentWeather && (() => {
          const main = currentWeather.weather[0]?.main.toLowerCase();
          if (main === 'mist' || main === 'haze' || main === 'fog') {
            return (
              <div className="weather-overlay fog-overlay">
                <div className="fog-band band-1" />
                <div className="fog-band band-2" />
              </div>
            );
          }

          if (main === 'rain' || main === 'drizzle') {
            return (
              <div className="weather-overlay rain-overlay" />
            );
          }

          if (main === 'clouds') {
            return (
              <div className="weather-overlay cloud-layer">
                <div className="cloud c1" />
                <div className="cloud c2" />
                <div className="cloud c3" />
              </div>
            );
          }

          return null;
        })()}
      </div>

      <div style={{ position: 'relative', zIndex: 20 }}>
      <div className="container mx-auto px-4 py-6 max-w-6xl">
        {/* Header */}
        <div className="glass-card rounded-2xl p-6 mb-6">
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
            <h1 className="text-3xl font-bold text-white">QuickSky</h1>
            
            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
              <div className="relative" ref={containerRef}>
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                <Input
                  placeholder="Search city..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 pr-4 bg-card-glass border-card-border text-white placeholder:text-gray-400 w-full sm:w-64 rounded-full h-10"
                />
                
                {/* Search dropdown rendered into a portal to avoid clipping/stacking context issues */}
                {searchResults.length > 0 && (
                  <SearchResultsPortal
                    containerSelector={() => containerRef.current}
                    results={searchResults}
                    onSelect={selectLocation}
                    onClose={() => setSearchResults([])}
                  />
                )}
              </div>
              
              <Button
                onClick={getCurrentLocationWeather}
                variant="secondary"
                size="sm"
                disabled={loading}
                className="bg-white/20 hover:bg-white/30 text-white border-white/30"
              >
                <MapPin className="w-4 h-4 mr-2" />
                Current Location
              </Button>
              
              <Button
                onClick={refreshWeather}
                variant="secondary"
                size="sm"
                disabled={refreshing || !currentWeather}
                className="bg-white/20 hover:bg-white/30 text-white border-white/30"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </Button>
              
              <InstallButton />
            </div>
          </div>
        </div>

        {loading && !currentWeather ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
            <p className="text-white">Loading weather data...</p>
          </div>
        ) : currentWeather ? (
          <div className="grid gap-6">
            {/* Current Weather */}
            <Card className="glass-card border-card-border">
              <CardHeader className="text-center pb-4">
                <div className="flex items-center justify-center gap-2 text-white mb-2">
                  <MapPin className="w-5 h-5" />
                  <CardTitle className="text-2xl font-bold">
                    {currentWeather.name}, {currentWeather.sys.country}
                  </CardTitle>
                </div>
                <div className="flex items-center justify-center gap-4">
                  {getWeatherIcon(currentWeather.weather[0].main, 48)}
                  <div className="text-6xl font-bold text-white">
                    {formatTemp(currentWeather.main.temp)}°C
                  </div>
                </div>
                <p className="text-xl text-gray-200 capitalize">
                  {currentWeather.weather[0].description}
                </p>
                <p className="text-gray-300">
                  Feels like {formatTemp(currentWeather.main.feels_like)}°C
                </p>
              </CardHeader>
              
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="glass-card p-4 rounded-xl text-center">
                    <Wind className="w-6 h-6 text-primary-glow mx-auto mb-2" />
                    <p className="text-sm text-gray-300">Wind</p>
                    <p className="text-lg font-semibold text-white">
                      {Math.round(currentWeather.wind.speed * 3.6)} km/h
                    </p>
                  </div>
                  
                  <div className="glass-card p-4 rounded-xl text-center">
                    <Droplets className="w-6 h-6 text-primary-glow mx-auto mb-2" />
                    <p className="text-sm text-gray-300">Humidity</p>
                    <p className="text-lg font-semibold text-white">
                      {currentWeather.main.humidity}%
                    </p>
                  </div>
                  
                  <div className="glass-card p-4 rounded-xl text-center">
                    <Gauge className="w-6 h-6 text-primary-glow mx-auto mb-2" />
                    <p className="text-sm text-gray-300">Pressure</p>
                    <p className="text-lg font-semibold text-white">
                      {currentWeather.main.pressure} hPa
                    </p>
                  </div>
                  
                  <div className="glass-card p-4 rounded-xl text-center">
                    <Eye className="w-6 h-6 text-primary-glow mx-auto mb-2" />
                    <p className="text-sm text-gray-300">Visibility</p>
                    <p className="text-lg font-semibold text-white">
                      {Math.round(currentWeather.visibility / 1000)} km
                    </p>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div className="glass-card p-4 rounded-xl text-center">
                    <Sunrise className="w-6 h-6 text-accent mx-auto mb-2" />
                    <p className="text-sm text-gray-300">Sunrise</p>
                    <p className="text-lg font-semibold text-white">
                      {new Date(currentWeather.sys.sunrise * 1000).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                  
                  <div className="glass-card p-4 rounded-xl text-center">
                    <Sunset className="w-6 h-6 text-accent mx-auto mb-2" />
                    <p className="text-sm text-gray-300">Sunset</p>
                    <p className="text-lg font-semibold text-white">
                      {new Date(currentWeather.sys.sunset * 1000).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* 5-Day Forecast */}
              {forecast && (<> 
                <Card className="glass-card border-card-border w-full">
                  <CardHeader>
                    <CardTitle className="text-white">5-Day Forecast</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {forecast.list
                        .filter((_, index) => index % 8 === 0)
                        .slice(0, 5)
                        .map((day, index) => (
                          <div key={index} className="flex items-center justify-between py-2">
                            <div className="flex items-center gap-3">
                              {getWeatherIcon(day.weather[0].main, 24)}
                              <div>
                                <p className="font-medium text-white">
                                  {formatDate(day.dt)}
                                </p>
                                <p className="text-sm text-gray-300 capitalize">
                                  {day.weather[0].description}
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold text-white">
                                {formatTemp(day.main.temp_max)}°
                              </p>
                              <p className="text-sm text-gray-300">
                                {formatTemp(day.main.temp_min)}°
                              </p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </CardContent>
                </Card>
                {/* Hourly 24h */}
                <Card className="glass-card border-card-border w-full">
                  <CardHeader>
                    <CardTitle className="text-white">Next 24 Hours</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {/* Mobile: horizontal scroll (flex). Desktop: 8-column grid, each tile fills its column so there's no scrollbar and no wasted space. */}
                    <div className="flex gap-3 overflow-x-auto py-2 md:grid md:grid-cols-4 md:grid-rows-2 md:gap-3 md:overflow-x-visible">
                      {oneCallHourly24 && oneCallHourly24.length ? (
                        oneCallHourly24.map((h: OneCallHourly, i: number) => (
                          <div key={i} className="min-w-[110px] sm:min-w-[100px] min-h-[110px] flex-shrink-0 glass-card p-4 rounded-lg text-center md:min-w-0 md:w-full md:h-40 flex flex-col items-center justify-center">
                            <div className="text-sm text-gray-200 mb-2">{new Date(h.dt * 1000).toLocaleTimeString([], { hour: '2-digit' })}</div>
                            <div className="text-3xl md:text-4xl font-bold text-white">{Math.round(h.temp)}°</div>
                            <div className="text-sm md:text-base text-gray-300 capitalize mt-2">{h.weather?.[0]?.main}</div>
                          </div>
                        ))
                      ) : (
                        <div className="text-gray-300">Hourly data not available</div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* UV Index */}
                <Card className="glass-card border-card-border w-full">
                  <CardHeader>
                    <CardTitle className="text-white">UV Index</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {uvIndex !== null ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col items-center justify-center">
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-semibold ${
                                uvIndex < 3 ? 'bg-green-500' : uvIndex < 6 ? 'bg-yellow-500' : uvIndex < 8 ? 'bg-orange-500' : uvIndex < 11 ? 'bg-red-500' : 'bg-purple-600'
                              }`}>
                              {uvIndex}
                            </div>
                            <div className="text-sm text-gray-300 mt-2">
                              {uvIndex < 3 ? 'Low' : uvIndex < 6 ? 'Moderate' : uvIndex < 8 ? 'High' : uvIndex < 11 ? 'Very High' : 'Extreme'}
                            </div>
                          </div>

                          <div className="text-sm text-gray-200">UV index measures the intensity of ultraviolet radiation from the sun. Take sun protection precautions when levels are high.</div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button size="sm" onClick={async () => {
                            if (!currentWeather) return;
                            setLoadingHistoricalUV(true);
                            const lat = currentWeather.coord.lat;
                            const lon = currentWeather.coord.lon;
                            // Request timemachine for ~24 hours ago
                            const ts = Math.floor(Date.now() / 1000) - 86400;
                            const arr = await weatherService.getHistoricalUVRange(lat, lon, ts);
                            setHistoricalUV(arr);
                            setLoadingHistoricalUV(false);
                          }}>{loadingHistoricalUV ? 'Loading...' : 'Show last 24h'}</Button>

                          {historicalUV && historicalUV.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto py-2">
                              {historicalUV.map((h) => (
                                <div key={h.dt} className="glass-card p-2 rounded-md text-center min-w-[72px]">
                                  <div className="text-xs text-gray-200">{new Date(h.dt * 1000).toLocaleTimeString([], { hour: '2-digit' })}</div>
                                  <div className="font-semibold text-white">{typeof h.uvi === 'number' ? h.uvi : '-'}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-gray-300">UV data not available</div>
                    )}
                  </CardContent>
                </Card>
              </>)}

              {/* Air Quality */}
              {airQuality && (
                <Card className="glass-card border-card-border">
                  <CardHeader>
                    <CardTitle className="text-white">Air Quality</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <div className={`w-3 h-3 rounded-full ${getAQIDescription(airQuality.list[0].main.aqi).color}`}></div>
                          <Badge variant="secondary" className="bg-white/20 text-white">
                            {getAQIDescription(airQuality.list[0].main.aqi).text}
                          </Badge>
                        </div>
                        <span className="text-2xl font-bold text-white">
                          AQI {airQuality.list[0].main.aqi}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div className="glass-card p-3 rounded-lg text-center">
                          <p className="text-xs text-gray-300">PM2.5</p>
                          <p className="font-semibold text-white">
                            {airQuality.list[0].components.pm2_5.toFixed(1)}
                          </p>
                        </div>
                        <div className="glass-card p-3 rounded-lg text-center">
                          <p className="text-xs text-gray-300">PM10</p>
                          <p className="font-semibold text-white">
                            {airQuality.list[0].components.pm10.toFixed(1)}
                          </p>
                        </div>
                        <div className="glass-card p-3 rounded-lg text-center">
                          <p className="text-xs text-gray-300">O₃</p>
                          <p className="font-semibold text-white">
                            {airQuality.list[0].components.o3.toFixed(1)}
                          </p>
                        </div>
                        <div className="glass-card p-3 rounded-lg text-center">
                          <p className="text-xs text-gray-300">NO₂</p>
                          <p className="font-semibold text-white">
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
          <div className="glass-card rounded-2xl p-8 text-center">
            <p className="text-white mb-4">No weather data available</p>
            <Button onClick={getCurrentLocationWeather} className="bg-primary hover:bg-primary/90">
              <MapPin className="w-4 h-4 mr-2" />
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