#pragma once

inline const char* predictWeather(float t, float h) {
  if (h <= 49.5000f) {
    if (t <= 19.5000f) {
      if (t <= 14.5000f) {
        if (t <= 10.5000f) {
          if (t <= 2.5000f) {
            return "Rainy";
          } else {
            return "Cloudy";
          }
        } else {
          return "Rainy";
        }
      } else {
        return "Sunny";
      }
    } else {
      if (t <= 44.5000f) {
        if (h <= 48.5000f) {
          if (t <= 20.5000f) {
            return "Sunny";
          } else {
            return "Sunny";
          }
        } else {
          if (t <= 31.5000f) {
            return "Sunny";
          } else {
            return "Sunny";
          }
        }
      } else {
        return "Rainy";
      }
    }
  } else {
    if (h <= 79.5000f) {
      if (t <= 34.5000f) {
        if (h <= 59.5000f) {
          if (t <= 19.5000f) {
            return "Cloudy";
          } else {
            return "Cloudy";
          }
        } else {
          if (h <= 69.5000f) {
            return "Cloudy";
          } else {
            return "Cloudy";
          }
        }
      } else {
        if (h <= 69.5000f) {
          if (t <= 43.5000f) {
            return "Sunny";
          } else {
            return "Sunny";
          }
        } else {
          if (t <= 64.5000f) {
            return "Sunny";
          } else {
            return "Sunny";
          }
        }
      }
    } else {
      if (t <= 34.5000f) {
        if (h <= 99.5000f) {
          if (t <= 16.5000f) {
            return "Rainy";
          } else {
            return "Rainy";
          }
        } else {
          if (t <= 15.5000f) {
            return "Cloudy";
          } else {
            return "Rainy";
          }
        }
      } else {
        if (t <= 84.5000f) {
          if (t <= 42.5000f) {
            return "Cloudy";
          } else {
            return "Sunny";
          }
        } else {
          return "Sunny";
        }
      }
    }
  }
}
