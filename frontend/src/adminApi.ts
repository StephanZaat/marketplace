import { createClient } from "./lib/httpClient";

const adminApi = createClient("admin_token", () => { window.location.href = "/admin/login"; });

export default adminApi;
