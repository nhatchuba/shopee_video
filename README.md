# Shopee Video App

Web app quản lý đơn hàng Shopee và video đóng gói.

## Stack

- **Frontend**: Next.js 14+ với TypeScript
- **Database**: SQLite (better-sqlite3)
- **UI**: shadcn/ui + Tailwind CSS
- **Deployment**: Localhost only

## Tính năng

### Hiện tại (Prototype)
- ✅ Thêm, xóa, tìm kiếm đơn hàng
- ✅ Lưu mã vận đơn, tên khách hàng, số điện thoại
- ✅ Liên kết video đóng gói với từng đơn hàng
- ✅ Xem danh sách video theo đơn hàng
- ✅ Giao diện hiện đại, responsive

### Sắp tới
- 📋 Import từ file Excel xuất từ Shopee
- 🎥 Upload video trực tiếp
- 🔍 Tìm kiếm nâng cao
- 📊 Thống kê đơn hàng

## Cài đặt và Chạy

## Cài đặt và Chạy

```bash
# Cài đặt dependencies
npm install

# Chạy development server
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) để xem app.

## Cấu trúc Database

### Bảng `orders`
- `id`: ID tự động
- `tracking_code`: Mã vận đơn (unique)
- `customer_name`: Tên khách hàng
- `phone`: Số điện thoại
- `address`: Địa chỉ
- `order_info`: Thông tin đơn hàng
- `created_at`, `updated_at`: Timestamps

### Bảng `videos`
- `id`: ID tự động
- `order_id`: Liên kết với đơn hàng
- `video_path`: Đường dẫn file video
- `file_name`: Tên file
- `file_size`: Kích thước file
- `duration`: Thời lượng video
- `created_at`: Timestamp

## API Routes

- `GET /api/orders` - Lấy danh sách đơn hàng
- `GET /api/orders?search=query` - Tìm kiếm đơn hàng
- `POST /api/orders` - Tạo đơn hàng mới
- `PUT /api/orders/[id]` - Cập nhật đơn hàng
- `DELETE /api/orders/[id]` - Xóa đơn hàng
- `GET /api/orders/[id]/videos` - Lấy video của đơn hàng
- `POST /api/orders/[id]/videos` - Thêm video cho đơn hàng
- `DELETE /api/orders/[id]/videos?videoId=X` - Xóa video

## Ghi chú

Database SQLite được lưu tại `shopee.db` trong thư mục root của project.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
