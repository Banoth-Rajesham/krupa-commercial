const LONGEST = 15000;
const GOOD_ENOUGH = 5; // metres

const PROBLEMS = {
  1: 'Location is blocked. Allow Location for this website in your browser settings, then try again.',
  2: 'Your location could not be found. Turn on Location (GPS) and try again.',
  3: 'Finding your location took too long. Stand near a door or window and try again.',
};

// A phone's first reading is often far off and gets better, so this listens for a while and keeps the most exact one.
export function findPlace() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('This browser cannot give your location.')); return; }
    let best = null;
    let problem = 3;
    let watch = null;
    const finish = () => {
      clearTimeout(timer);
      navigator.geolocation.clearWatch(watch);
      if (best) resolve(best); else reject(new Error(PROBLEMS[problem]));
    };
    const timer = setTimeout(finish, LONGEST);
    watch = navigator.geolocation.watchPosition(({ coords }) => {
      if (!best || coords.accuracy < best.accuracy) best = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
      if (best.accuracy <= GOOD_ENOUGH) finish();
    }, error => { problem = error.code; if (error.code === 1) finish(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: LONGEST });
  });
}

export const showTime = at => new Date(at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
