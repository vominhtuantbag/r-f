-- =============================================================================
-- Cross-app Realtime sync: Admin ↔ Landing / Rider / Driver / Partner
-- Extends publication, seeds CMS/platform keys, landing leads + FAQ storage.
-- =============================================================================

-- 1) Publish additional tables for postgres_changes across apps
do $$
declare
  t text;
begin
  foreach t in array array[
    'app_settings',
    'cms_pages',
    'support_tickets',
    'profiles',
    'restaurants',
    'menu_items',
    'promo_codes',
    'vehicle_types',
    'withdrawal_requests',
    'wallet_transactions',
    'delivery_zones',
    'markets'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then null;
      when undefined_table then null;
    end;
  end loop;
end $$;

-- 2) Landing lead / contact enquiries (public insert, staff read)
create table if not exists public.landing_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  topic text not null default 'general',
  message text not null,
  status text not null default 'new' check (status in ('new', 'open', 'resolved')),
  source text not null default 'landing',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists landing_leads_status_idx on public.landing_leads (status, created_at desc);

alter table public.landing_leads enable row level security;

drop policy if exists landing_leads_public_insert on public.landing_leads;
create policy landing_leads_public_insert on public.landing_leads
  for insert with check (true);

drop policy if exists landing_leads_staff_select on public.landing_leads;
create policy landing_leads_staff_select on public.landing_leads
  for select using (public.is_staff());

drop policy if exists landing_leads_staff_update on public.landing_leads;
create policy landing_leads_staff_update on public.landing_leads
  for update using (public.is_staff()) with check (public.is_staff());

do $$
begin
  begin
    alter publication supabase_realtime add table public.landing_leads;
  exception when duplicate_object then null; when undefined_object then null;
  end;
end $$;

-- 3) Seed platform / website keys (idempotent)
insert into public.app_settings (key, value) values
  (
    'modules',
    '{"rides":true,"parcels":true,"intercity":false,"food":true,"subscriptions":true}'::jsonb
  ),
  (
    'integrations',
    '{"mapProvider":"osm"}'::jsonb
  ),
  (
    'landing_content',
    '{
      "bannerTitle":"Hỏa Tiễn: Gọi Xe & Đặt Đồ Ăn",
      "bannerSubtitle":"Xe ôm / xe 2 bánh với lộ trình trực tiếp, cộng thêm hàng trăm quán ngon giao nhanh và ưu đãi mỗi ngày.",
      "rideTitle":"Đặt xe",
      "rideDescription":"Gọi xe ôm hoặc xe 2 bánh nhanh chóng, giá minh bạch trước khi đặt.",
      "foodTitle":"Giao đồ ăn",
      "foodDescription":"Đặt món từ quán yêu thích, theo dõi giao hàng trực tiếp đến cửa.",
      "footerAbout":"Hỏa Tiễn — nền tảng gọi xe và giao đồ ăn tại Việt Nam.",
      "footerCopyright":"© Hỏa Tiễn. Bảo lưu mọi quyền.",
      "faqTeaserTitle":"Câu hỏi thường gặp",
      "faqTeaserBody":"Tìm nhanh câu trả lời về đặt xe, giao đồ ăn, thanh toán và hỗ trợ."
    }'::jsonb
  ),
  (
    'website_faqs',
    '[
      {"id":"faq-1","question":"Hỏa Tiễn hỗ trợ hình thức thanh toán nào?","answer":"Bạn có thể thanh toán tiền mặt khi nhận chuyến/đơn, hoặc dùng ví Hỏa Tiễn (khi đã nạp).","sortOrder":1,"isActive":true},
      {"id":"faq-2","question":"Hỏa Tiễn đang hoạt động ở những khu vực nào?","answer":"Chúng tôi mở dần theo từng thị trường. Trong ứng dụng, hệ thống gợi ý điểm đón/giao theo khu vực đang phủ sóng.","sortOrder":2,"isActive":true},
      {"id":"faq-3","question":"Làm sao để đăng ký làm tài xế hoặc đối tác quán ăn?","answer":"Mở cổng Tài xế hoặc Đối tác và hoàn tất hồ sơ theo hướng dẫn trên ứng dụng.","sortOrder":3,"isActive":true},
      {"id":"faq-4","question":"Tôi có cần cài app điện thoại không?","answer":"Không bắt buộc. Bạn có thể dùng bản Web; bản mobile sẵn sàng khi cần.","sortOrder":4,"isActive":true}
    ]'::jsonb
  )
on conflict (key) do nothing;

-- 4) Seed published CMS pages (Vietnamese)
insert into public.cms_pages (slug, title, body_markdown, locale, is_published)
values
  ('about', 'Giới thiệu về chúng tôi', 'Hỏa Tiễn kết nối khách hàng với tài xế và đối tác quán ăn trên cùng một ứng dụng.', 'vi', true),
  ('cookie', 'Chính sách Cookie', 'Chúng tôi sử dụng cookie để cải thiện trải nghiệm duyệt web của bạn.', 'vi', true),
  ('privacy', 'Chính sách quyền riêng tư', 'Chúng tôi bảo vệ dữ liệu cá nhân theo quy định pháp luật Việt Nam.', 'vi', true),
  ('refund', 'Chính sách hoàn tiền & hủy đơn', 'Bạn có thể hủy chuyến hoặc đơn theo điều kiện hiển thị trên ứng dụng.', 'vi', true),
  ('terms', 'Điều khoản & điều kiện', 'Khi sử dụng Hỏa Tiễn, bạn đồng ý với các điều khoản dịch vụ sau.', 'vi', true)
on conflict (slug) do nothing;
