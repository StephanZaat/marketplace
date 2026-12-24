import toast from "react-hot-toast";
import { apiErrorMessage } from "../../lib/apiError";

/** Do something and always say how it went. Resolves to false when it failed. */
export async function runAction(action: () => Promise<unknown>, done: string, failed: string): Promise<boolean> {
  try {
    await action();
    toast.success(done);
    return true;
  } catch (err) {
    toast.error(apiErrorMessage(err, failed));
    return false;
  }
}
