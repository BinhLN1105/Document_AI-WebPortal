import { ApiClientError } from "@/lib/api";

type Pick = (en: string, vi: string) => string;

/** Turns an API failure into a message that says what to do next. */
export function describeError(err: unknown, pick: Pick, fallback: string): string {
  if (err instanceof ApiClientError) {
    if (err.code === "DAILY_QUOTA_EXCEEDED") {
      return pick(
        "This key has used all of its jobs for today. Try again tomorrow, or ask an admin to raise the daily quota.",
        "Key này đã dùng hết số job trong ngày. Hãy thử lại vào ngày mai hoặc nhờ Admin tăng hạn mức."
      );
    }
    if (err.code === "INVALID_API_KEY") {
      return pick(
        "This API key is wrong, turned off, expired, or revoked. Check it, or leave the field empty to use your Default key.",
        "API key này sai, đang tắt, hết hạn hoặc đã bị thu hồi. Hãy kiểm tra lại, hoặc để trống để dùng key Default."
      );
    }
    if (err.code === "INSUFFICIENT_SCOPE") {
      return pick(
        "This API key can only read data. Use a key that can run jobs, or leave the field empty.",
        "API key này chỉ có quyền đọc. Hãy dùng key chạy được job, hoặc để trống ô này."
      );
    }
    if (err.code === "DEFAULT_KEY_DISABLED") {
      return pick(
        "Your Default key is disabled. Ask an admin to turn it back on.",
        "Key Default của bạn đang bị tắt. Hãy nhờ Admin bật lại."
      );
    }
    if (err.code === "KEY_NAME_RESERVED") {
      return pick(
        "The name Default is reserved for the Playground key. Choose another name.",
        "Tên Default dành riêng cho key của Playground. Hãy chọn tên khác."
      );
    }
    if (err.status === 429) {
      return pick(
        "Too many requests in a short time. Wait about a minute, then try again.",
        "Bạn gửi quá nhiều request trong thời gian ngắn. Hãy chờ khoảng một phút rồi thử lại."
      );
    }
    return err.message;
  }
  if (err instanceof TypeError) {
    return pick(
      "Could not reach the API. Check that the backend is running.",
      "Không kết nối được tới API. Hãy kiểm tra backend có đang chạy không."
    );
  }
  return err instanceof Error ? err.message : fallback;
}

/** Explains why a job that did start has failed. */
export function describeJobError(error: { code: string; message: string }, pick: Pick): string {
  if (error.code === "BRANCH_NOT_FOUND") {
    return pick(
      "This branch does not exist on GitHub. Choose another branch, then run the job again.",
      "Nhánh này không có trên GitHub. Hãy chọn nhánh khác rồi chạy lại job."
    );
  }
  if (error.code === "COMMIT_NOT_FOUND") {
    return pick(
      "GitHub does not have this commit. Use the full SHA, or leave the commit empty for the latest.",
      "GitHub không có commit này. Hãy dùng mã commit đầy đủ hoặc để trống để lấy commit mới nhất."
    );
  }
  return error.message;
}
