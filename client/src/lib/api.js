export async function apiRequest(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export const DEFAULT_SITE_SETTINGS = {
  contactEmail: 'oucecipher@osmania.ac.in',
  instagramUrl: '',
  linkedinUrl: '',
  defaultRegistrationFormUrl: '',
};

let settingsPromise = null;

export function getSiteSettingsCached(forceRefresh = false) {
  if (!settingsPromise || forceRefresh) {
    settingsPromise = apiRequest('/settings')
      .then((res) => ({ ...DEFAULT_SITE_SETTINGS, ...(res.settings || {}) }))
      .catch(() => ({ ...DEFAULT_SITE_SETTINGS }));
  }
  return settingsPromise;
}
