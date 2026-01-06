'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Package, Camera, List } from 'lucide-react';

export default function HomePage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full">
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Package className="h-16 w-16 text-blue-600" />
            <h1 className="text-5xl font-bold text-slate-900">
              Shopee Video
            </h1>
          </div>
          <p className="text-xl text-slate-600">
            Hệ thống quản lý video đóng gói đơn hàng
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Quản Lý Button */}
          <Card 
            className="p-8 hover:shadow-2xl transition-all cursor-pointer border-2 hover:border-blue-500 group"
            onClick={() => router.push('/manage')}
          >
            <div className="text-center">
              <div className="w-24 h-24 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6 group-hover:bg-blue-200 transition-colors">
                <List className="h-12 w-12 text-blue-600" />
              </div>
              <h2 className="text-3xl font-bold text-slate-900 mb-3">
                Quản Lý
              </h2>
              <p className="text-slate-600 mb-6">
                Xem danh sách đơn hàng đã quay video
              </p>
              <Button 
                size="lg" 
                className="w-full bg-blue-600 hover:bg-blue-700 text-lg py-6"
              >
                Xem Danh Sách
              </Button>
            </div>
          </Card>

          {/* Quay Video Button */}
          <Card 
            className="p-8 hover:shadow-2xl transition-all cursor-pointer border-2 hover:border-red-500 group"
            onClick={() => router.push('/record-flow')}
          >
            <div className="text-center">
              <div className="w-24 h-24 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6 group-hover:bg-red-200 transition-colors">
                <Camera className="h-12 w-12 text-red-600" />
              </div>
              <h2 className="text-3xl font-bold text-slate-900 mb-3">
                Quay Video
              </h2>
              <p className="text-slate-600 mb-6">
                Bắt đầu quay video đóng gói đơn hàng
              </p>
              <Button 
                size="lg" 
                className="w-full bg-red-600 hover:bg-red-700 text-lg py-6"
              >
                Bắt Đầu Quay
              </Button>
            </div>
          </Card>
        </div>

        <div className="mt-8 text-center text-sm text-slate-500">
          <p>💡 Quét QR → Quay tự động → Quét lại để dừng</p>
        </div>
      </div>
    </div>
  );
}
