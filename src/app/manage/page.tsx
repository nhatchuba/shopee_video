'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Download, Trash2, Video, Calendar } from 'lucide-react';

interface Order {
  id: number;
  tracking_code: string;
  video_count: number;
  created_at: string;
}

interface VideoItem {
  id: number;
  video_path: string;
  file_name: string;
  created_at: string;
}

interface GroupedSession {
  date: string;
  sessions: {
    order: Order;
    videos: VideoItem[];
  }[];
}

export default function ManagePage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [groupedSessions, setGroupedSessions] = useState<GroupedSession[]>([]);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      const res = await fetch('/api/orders');
      const data = await res.json();
      setOrders(data);
      
      // Group orders by date and fetch videos for each
      await groupOrdersByDate(data);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const groupOrdersByDate = async (ordersData: Order[]) => {
    const grouped: { [key: string]: Order[] } = {};
    
    // Group by date
    ordersData.forEach(order => {
      const date = new Date(order.created_at).toLocaleDateString('vi-VN');
      if (!grouped[date]) {
        grouped[date] = [];
      }
      grouped[date].push(order);
    });

    // Fetch videos for each order and create grouped sessions
    const groupedArray: GroupedSession[] = [];
    
    for (const date of Object.keys(grouped).sort((a, b) => {
      const dateA = new Date(grouped[b][0].created_at);
      const dateB = new Date(grouped[a][0].created_at);
      return dateB.getTime() - dateA.getTime();
    })) {
      const sessionsForDate = await Promise.all(
        grouped[date].map(async (order) => {
          try {
            const res = await fetch(`/api/orders/${order.id}/videos`);
            const videos = await res.json();
            return { order, videos };
          } catch (error) {
            console.error('Error fetching videos for order:', order.id);
            return { order, videos: [] };
          }
        })
      );
      
      groupedArray.push({
        date,
        sessions: sessionsForDate
      });
    }
    
    setGroupedSessions(groupedArray);
  };

  const handleDeleteOrder = async (id: number) => {
    if (!confirm('Bạn có chắc muốn xóa phiên này và tất cả video liên quan?')) return;

    try {
      await fetch(`/api/orders/${id}`, { method: 'DELETE' });
      fetchOrders();
    } catch (error) {
      console.error('Error deleting order:', error);
    }
  };

  const handleDeleteVideo = async (videoId: number, orderId: number) => {
    if (!confirm('Bạn có chắc muốn xóa video này?')) return;

    try {
      await fetch(`/api/orders/${orderId}/videos?video_id=${videoId}`, { method: 'DELETE' });
      fetchOrders();
    } catch (error) {
      console.error('Error deleting video:', error);
    }
  };

  const handleDownloadVideo = async (video: VideoItem) => {
    try {
      const response = await fetch(`/api/videos/${video.id}/download`);
      
      if (!response.ok) {
        throw new Error('Download failed');
      }
      
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = video.file_name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download error:', error);
      alert('Không thể tải video');
    }
  };

  const handleDeleteAll = async () => {
    if (!confirm(`⚠️ BẠN CÓ CHẮC CHẮN?\n\nĐiều này sẽ xóa TẤT CẢ ${orders.length} phiên quay và tất cả video liên quan!\n\nHành động này KHÔNG THỂ HOÀN TÁC!`)) {
      return;
    }

    try {
      // Delete all orders
      await Promise.all(
        orders.map(order => fetch(`/api/orders/${order.id}`, { method: 'DELETE' }))
      );
      
      alert('✓ Đã xóa tất cả phiên thành công!');
      fetchOrders();
    } catch (error) {
      console.error('Error deleting all orders:', error);
      alert('❌ Có lỗi khi xóa. Vui lòng thử lại!');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto py-8 px-4 max-w-6xl">
        <div className="mb-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => router.push('/home-main')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Trang Chủ
          </Button>
          <h1 className="text-3xl font-bold">Quản Lý Đơn Hàng</h1>
          {orders.length > 0 && (
            <Button 
              variant="destructive" 
              onClick={handleDeleteAll}
              className="gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Xóa Tất Cả ({orders.length})
            </Button>
          )}
          {orders.length === 0 && <div className="w-24"></div>}
        </div>

        {groupedSessions.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-slate-500">
              Chưa có phiên quay video nào
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {groupedSessions.map((dayGroup, dayIndex) => (
              <div key={dayIndex}>
                {/* Date Header */}
                <div className="flex items-center gap-3 mb-4">
                  <Calendar className="h-5 w-5 text-blue-600" />
                  <h2 className="text-xl font-bold text-slate-800">{dayGroup.date}</h2>
                  <div className="flex-1 h-px bg-gradient-to-r from-slate-300 to-transparent"></div>
                  <Badge variant="secondary" className="text-sm">
                    {dayGroup.sessions.length} phiên
                  </Badge>
                </div>

                {/* Sessions for this date */}
                <div className="space-y-4 ml-8">
                  {dayGroup.sessions.map((session, sessionIndex) => (
                    <Card key={session.order.id} className="overflow-hidden border-l-4 border-l-blue-500">
                      <CardHeader className="bg-slate-50 pb-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Badge variant="outline" className="font-mono text-base px-3 py-1">
                              Phiên #{sessionIndex + 1}
                            </Badge>
                            <div>
                              <p className="font-bold text-lg">{session.order.tracking_code}</p>
                              <p className="text-xs text-slate-500">
                                {new Date(session.order.created_at).toLocaleTimeString('vi-VN')}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="default" className="gap-1">
                              <Video className="h-3 w-3" />
                              {session.videos.length} video
                            </Badge>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteOrder(session.order.id)}
                              className="text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardHeader>

                      {/* Videos in this session */}
                      {session.videos.length > 0 && (
                        <CardContent className="pt-4">
                          <div className="grid gap-3">
                            {session.videos.map((video, videoIndex) => (
                              <div 
                                key={video.id} 
                                className="flex items-center justify-between p-3 bg-white rounded-lg border border-slate-200 hover:border-blue-300 hover:shadow-sm transition-all"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-semibold text-sm">
                                    {videoIndex + 1}
                                  </div>
                                  <div>
                                    <p className="font-medium text-sm">{video.file_name}</p>
                                    <p className="text-xs text-slate-500">
                                      {new Date(video.created_at).toLocaleString('vi-VN')}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleDownloadVideo(video)}
                                    className="gap-2"
                                  >
                                    <Download className="h-4 w-4" />
                                    Tải về
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleDeleteVideo(video.id, session.order.id)}
                                    className="text-red-500 hover:text-red-700"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
