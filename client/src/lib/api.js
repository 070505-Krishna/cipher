export async function apiRequest(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    cache: 'no-store',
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

export function getSiteSettingsCached() {
  return apiRequest('/settings')
    .then((res) => ({ ...DEFAULT_SITE_SETTINGS, ...(res.settings || {}) }))
    .catch(() => ({ ...DEFAULT_SITE_SETTINGS }));
}
