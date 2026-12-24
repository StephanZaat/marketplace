import toast from "react-hot-toast";
import { apiStatus } from "./lib/apiError";
import { createClient } from "./lib/httpClient";

const adminApi = createClient("admin_token", () => { window.location.href = "/admin/login"; });

// Pages only handle what they got; a list that failed to load must not look empty without a word.
adminApi.interceptors.response.use(undefined, (err) => {
  if (err.config?.method === "get" && apiStatus(err) !== 401) {
    toast.error("Loading failed. Reload the page to try again.", { id: "admin-load" });
  }
  return Promise.reject(err);
});

export default adminApi;
