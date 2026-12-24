import axios, { AxiosInstance } from "axios";

/**
 * An API client that sends the session token kept under `storageKey` and stores
 * the renewed one the backend returns while the old one is in use.
 */
export function createClient(storageKey: string, onExpired: () => void): AxiosInstance {
  const client = axios.create({ baseURL: "/api" });

  client.interceptors.request.use((config) => {
    const token = localStorage.getItem(storageKey);
    // A caller may pass its own token (e.g. halfway through the 2FA login)
    if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  client.interceptors.response.use(
    (res) => {
      const renewed = res.headers["x-refreshed-token"];
      if (renewed && localStorage.getItem(storageKey)) localStorage.setItem(storageKey, renewed);
      return res;
    },
    (err) => {
      const url: string = err.config?.url ?? "";
      // Login pages show their own errors; the unread counter polls in the background.
      const handledElsewhere = /\/auth\/|\/messages\/unread/.test(url);
      if (err.response?.status === 401 && localStorage.getItem(storageKey) && !handledElsewhere) {
        localStorage.removeItem(storageKey);
        onExpired();
      }
      return Promise.reject(err);
    }
  );
  return client;
}
