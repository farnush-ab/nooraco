/** خطای دامنه‌ای با پیام فارسی و status عددی؛ adminErrorResponse آن را به پاسخ HTTP تبدیل می‌کند. */
export class AdminError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
