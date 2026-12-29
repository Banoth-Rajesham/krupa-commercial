// Stops waiting when the server does not answer, so no page or button stays stuck. Saving gets longer, for photos on a slow network.
const LOAD_WAIT = 30 * 1000;
const SAVE_WAIT = 60 * 1000;

const networkProblem = error => new Error(error.name === 'TimeoutError'
  ? 'The server took too long to answer. Check your internet connection and try again.'
  : 'The server could not be reached. Check your internet connection and try again.');

export async function apiRequest(path, options = {}) {
  const signal = AbortSignal.timeout?.(options.method ? SAVE_WAIT : LOAD_WAIT); // very old browsers do not have it
  const response = await fetch(`/api/${path}`, { ...options, signal }).catch(error => { throw networkProblem(error); });
  let data;

  try {
    data = await response.json();
  } catch (error) {
    if (error.name === 'TimeoutError') throw networkProblem(error);
    throw new Error(`The API returned an invalid response (${response.status}).`);
  }

  if (!response.ok) {
    throw Object.assign(new Error(data?.error || `Request failed (${response.status}).`), { status: response.status });
  }

  return data;
}

export function jsonRequest(method, body) {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}
