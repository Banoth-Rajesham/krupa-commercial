const LONGEST = 12000;
const GOOD_ENOUGH = 5; // metres

const PROBLEMS = {
  1: 'Location is blocked. Allow Location for this website in your browser settings, then try again.',
  2: 'Your location could not be found. Turn on Location (GPS) and try again.',
  3: 'Finding your location took too long. Stand near a door or window and try again.',
};

// A phone's first reading is often far off and gets better, so this listens for a while and keeps the most exact one.
// With "accept", each better reading is tried at once, and the first one that is accepted ends the wait.
export function findPlace(accept) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('This browser cannot give your location.')); return; }
    let best = null;
    let problem = new Error(PROBLEMS[3]);
    let trying = false;
    let ended = false;
    let watch = null;
    const finish = () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      navigator.geolocation.clearWatch(watch);
      if (best && !accept) resolve(best); else reject(problem);
    };
    const attempt = async () => {
      if (trying || ended) return;
      trying = true;
      const place = best;
      try {
        await accept(place);
        if (!ended) { ended = true; clearTimeout(timer); navigator.geolocation.clearWatch(watch); resolve(place); }
      } catch (error) {
        problem = error;
        if (place.accuracy <= GOOD_ENOUGH) finish();
      }
      trying = false;
      if (best !== place) attempt();
    };
    const timer = setTimeout(finish, LONGEST);
    watch = navigator.geolocation.watchPosition(({ coords }) => {
      if (best && coords.accuracy >= best.accuracy) return;
      best = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
      if (accept) attempt();
      else if (best.accuracy <= GOOD_ENOUGH) finish();
    }, error => { if (!best) problem = new Error(PROBLEMS[error.code]); if (error.code === 1) finish(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: LONGEST });
  });
}

export const showTime = at => new Date(at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
