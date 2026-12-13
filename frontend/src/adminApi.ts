import axios from "axios";

const adminApi = axios.create({
  baseURL: "/api",
});

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem("admin_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

adminApi.interceptors.response.use(
  (res) => {
    // Sliding session: the backend sends a renewed token while the old one is in use
    const renewed = res.headers["x-refreshed-token"];
    if (renewed && localStorage.getItem("admin_token")) localStorage.setItem("admin_token", renewed);
    return res;
  },
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("admin_token");
      window.location.href = "/admin/login";
    }
    return Promise.reject(err);
  }
);

export default adminApi;
