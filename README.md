# CodeDoc Cloud — Developer Web Portal (Nhóm 2.1)

Cổng web quản trị & cấp phát API Key độc lập cho hệ thống **Code Documentation Generator** (`Documentation_AI`).

## Tính năng chính

- **Xác thực Supabase Auth (JWT):** Đăng ký / đăng nhập qua Supabase Auth; người dùng đầu tiên (hoặc email khai báo trong `PORTAL_ADMIN_EMAILS` ở Backend) tự động nhận vai trò `admin`.
- **Phân quyền RBAC 3 vai trò (Least Privilege):**
  - `admin`: Toàn quyền cấp `service` / `sandbox` / `readonly` key, chỉnh rate-limit & quota ngày, duyệt nâng quyền user (`viewer` → `developer`) & xem Audit Logs.
  - `developer`: Tự tạo `sandbox` / `readonly` key, theo dõi job & thống kê của riêng mình, kiểm thử trên API Playground.
  - `viewer` *(mặc định cho tài khoản mới tự đăng ký)*: Chỉ xem dữ liệu của riêng mình, không tạo được API Key để tránh người lạ đốt quota LLM cho tới khi Admin duyệt nâng quyền.
- **API Keys Manager (Chuẩn Cloud):**
  - Chỉ hiển thị raw key đúng **1 lần duy nhất** lúc tạo hoặc xoay (Rotate); Backend chỉ lưu hash `SHA-256`.
  - Hỗ trợ tạm dừng (`Pause/Resume`), xoay key (`Rotate`), thu hồi vĩnh viễn (`Revoke`) và thiết lập ngày hết hạn.
- **Jobs Monitor & API Playground:**
  - Theo dõi tiến độ realtime (`percent`, `stage`, `completed_steps/total_steps`) và xem trực tiếp tài liệu Markdown + sơ đồ Mermaid đầu ra.
  - Gọi thử trực tiếp `POST /api/v1/docs/analyze` → `GET /api/v1/docs/jobs/:job_id` kèm snippet cURL & TypeScript.

## Hướng dẫn cài đặt & chạy Local

### Bước 1: Chạy SQL Migration trên Supabase
Mở **Supabase Dashboard → SQL Editor**, dán và chạy toàn bộ file `supabase/portal_schema.sql` từ repo Backend (`Documentation_AI`).

### Bước 2: Cấu hình Backend (`Documentation_AI/.env`)
Đảm bảo Backend có đủ biến Supabase và thêm 2 biến cho Portal:
```env
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-supabase-secret-key>
PORTAL_CORS_ORIGINS=http://localhost:5173
PORTAL_ADMIN_EMAILS=admin@your-domain.com
```
Sau đó chạy Backend: `npm run dev` (mặc định lắng nghe tại `http://localhost:3000`).

### Bước 3: Cấu hình & chạy Web Portal (`HKDN_FPT_WebPortal`)
```bash
cp .env.example .env
```
Điền thông tin vào `.env` (**Lưu ý:** chỉ dùng **Publishable / Anon Key**, tuyệt đối không đặt `service_role` / `secret_key` ở Frontend):
```env
VITE_API_BASE_URL=http://localhost:3000
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-supabase-publishable-or-anon-key>
```
Cài đặt và chạy:
```bash
npm install
npm run dev
```
Truy cập `http://localhost:5173`.

## Triển khai Production (Vercel / Cloudflare Pages)
1. Đẩy repo `HKDN_FPT_WebPortal` lên GitHub và import vào Vercel hoặc Cloudflare Pages (Framework: **Vite**, Build command: `npm run build`, Output directory: `dist`).
2. Thêm 3 biến môi trường `VITE_API_BASE_URL` (VD: `https://codedoc-21.southeastasia.cloudapp.azure.com`), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. Cập nhật `PORTAL_CORS_ORIGINS=https://<ten-mien-portal-cua-ban>` trong `.env` trên Azure VPS Backend rồi restart container Docker.
