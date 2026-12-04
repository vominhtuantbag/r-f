export interface AppNotification {
  id: string;
  title: string;
  body: string;
  timestamp: string;
}

/** Thông báo live — danh sách rỗng cho đến khi có API inbox. */
export const MOCK_NOTIFICATIONS: AppNotification[] = [];
