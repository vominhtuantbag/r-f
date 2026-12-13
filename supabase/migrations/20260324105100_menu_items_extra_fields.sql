-- =============================================================================
-- Bổ sung trường mở rộng cho bảng public.menu_items phục vụ màn Hình "Thêm món"
-- trên Hỏa Tiễn Partner:
--   - sale_price_minor: Giá khuyến mãi tùy chọn (đ)
--   - is_featured: Đánh dấu món nổi bật
--   - prep_time_minutes: Thời gian chuẩn bị (phút)
-- =============================================================================

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS sale_price_minor bigint
    CHECK (sale_price_minor IS NULL OR sale_price_minor >= 0),
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS prep_time_minutes int NOT NULL DEFAULT 15
    CHECK (prep_time_minutes >= 0 AND prep_time_minutes <= 240);

NOTIFY pgrst, 'reload schema';
