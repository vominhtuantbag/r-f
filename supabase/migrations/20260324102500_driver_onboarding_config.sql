-- Dynamic onboarding fields from Admin (document types + vehicle requirements).
-- Relax doc_type check so Admin-defined keys can be uploaded.
-- Store vehicle answers as jsonb for dynamic vehicle requirement fields.

alter table public.driver_documents
  drop constraint if exists driver_documents_doc_type_check;

alter table public.drivers
  add column if not exists vehicle_answers jsonb not null default '{}'::jsonb;

-- Public catalog keys for Driver app (Admin writes; all apps may read via existing RLS)
insert into public.app_settings (key, value, updated_at)
values
  (
    'driver_document_types',
    '[
      {"id":"doc-gplx","key":"license","audience":"driver","name":"Giấy phép lái xe","description":"Mặt trước, chụp rõ nét","isActive":true,"requiresExpiry":true,"requiredInAllRegions":true,"regionIds":[],"sortOrder":1},
      {"id":"doc-cccd","key":"id_card","audience":"driver","name":"CCCD / CMND","description":"Chụp rõ nét hai mặt trên một ảnh hoặc tải lên từng mặt","isActive":true,"requiresExpiry":false,"requiredInAllRegions":true,"regionIds":[],"sortOrder":2},
      {"id":"doc-cavet","key":"vehicle_registration","audience":"driver","name":"Giấy đăng ký xe (Cà vẹt)","description":"Giấy chứng nhận đăng ký phương tiện","isActive":true,"requiresExpiry":false,"requiredInAllRegions":true,"regionIds":[],"sortOrder":3},
      {"id":"doc-portrait","key":"profile_photo","audience":"driver","name":"Ảnh chân dung","description":"Ảnh chụp rõ khuôn mặt của bạn","isActive":true,"requiresExpiry":false,"requiredInAllRegions":true,"regionIds":[],"sortOrder":4}
    ]'::jsonb,
    timezone('utc', now())
  ),
  (
    'driver_vehicle_requirements',
    '[
      {"id":"vreq-service","key":"service_kind","name":"Loại dịch vụ","dataType":"text","isActive":true,"sortOrder":1},
      {"id":"vreq-make-model","key":"make_model","name":"Hãng & dòng xe","dataType":"text","isActive":true,"sortOrder":2},
      {"id":"vreq-plate","key":"plate","name":"Biển số xe","dataType":"text","isActive":true,"sortOrder":3},
      {"id":"vreq-color","key":"color","name":"Màu sắc xe","dataType":"text","isActive":true,"sortOrder":4},
      {"id":"vreq-photo","key":"photo","name":"Hình ảnh phương tiện","dataType":"file","isActive":true,"sortOrder":5}
    ]'::jsonb,
    timezone('utc', now())
  )
on conflict (key) do nothing;
