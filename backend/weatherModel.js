// Ported directly from arduino/esp32_smart_home/weather_model.h
function predictWeather(t, h) {
  if (typeof t !== 'number' || typeof h !== 'number' || Number.isNaN(t) || Number.isNaN(h)) {
    return 'Unknown';
  }

  if (h <= 49.5) {
    if (t <= 19.5) {
      if (t <= 14.5) {
        if (t <= 10.5) {
          return t <= 2.5 ? 'Rainy' : 'Cloudy';
        }
        return 'Rainy';
      }
      return 'Sunny';
    } else {
      if (t <= 44.5) {
        return 'Sunny';
      }
      return 'Rainy';
    }
  } else {
    if (h <= 79.5) {
      if (t <= 34.5) {
        return 'Cloudy';
      }
      return 'Sunny';
    } else {
      if (t <= 34.5) {
        if (h <= 99.5) {
          return 'Rainy';
        }
        return t <= 15.5 ? 'Cloudy' : 'Rainy';
      } else {
        if (t <= 84.5) {
          return t <= 42.5 ? 'Cloudy' : 'Sunny';
        }
        return 'Sunny';
      }
    }
  }
}

module.exports = { predictWeather };
