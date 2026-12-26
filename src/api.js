export async function apiRequest(path, options) {
  const response = await fetch(`/api/${path}`, options);
  let data;

  try {
    data = await response.json();
  } catch {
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
