'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Search, Plus, Video, Trash2, Package, Camera, Download, Play, QrCode, Edit } from 'lucide-react';

interface Order {
  id: number;
  tracking_code: string;
  customer_name: string | null;
  phone: string | null;
  address: string | null;
  order_info: string | null;
  video_count: number;
  created_at: string;
}

interface Video {
  id: number;
  order_id: number;
  video_path: string;
  file_name: string;
  created_at: string;
}

export default function Home() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddOrderOpen, setIsAddOrderOpen] = useState(false);
  const [isEditOrderOpen, setIsEditOrderOpen] = useState(false);
  const [isAddVideoOpen, setIsAddVideoOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [selectedOrderVideos, setSelectedOrderVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(false);

  // Form states
  const [newOrder, setNewOrder] = useState({
    tracking_code: '',
    customer_name: '',
    phone: '',
    address: '',
    order_info: ''
  });

  const [editOrder, setEditOrder] = useState<Order | null>(null);

  const [newVideo, setNewVideo] = useState({
    video_path: '',
    file_name: ''
  });

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      const url = searchQuery 
        ? `/api/orders?search=${encodeURIComponent(searchQuery)}`
        : '/api/orders';
      const res = await fetch(url);
      const data = await res.json();
      setOrders(data);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const handleAddOrder = async () => {
    if (!newOrder.tracking_code) return;

    setLoading(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newOrder)
      });

      if (res.ok) {
        setIsAddOrderOpen(false);
        setNewOrder({ tracking_code: '', customer_name: '', phone: '', address: '', order_info: '' });
        fetchOrders();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to add order');
      }
    } catch (error) {
      console.error('Error adding order:', error);
      alert('Failed to add order');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateOrder = async () => {
    if (!editOrder) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${editOrder.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: editOrder.customer_name,
          phone: editOrder.phone,
          address: editOrder.address,
          order_info: editOrder.order_info
        })
      });

      if (res.ok) {
        setIsEditOrderOpen(false);
        setEditOrder(null);
        fetchOrders();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update order');
      }
    } catch (error) {
      console.error('Error updating order:', error);
      alert('Failed to update order');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteOrder = async (id: number) => {
    if (!confirm('Bạn có chắc muốn xóa đơn hàng này?')) return;

    try {
      await fetch(`/api/orders/${id}`, { method: 'DELETE' });
      fetchOrders();
    } catch (error) {
      console.error('Error deleting order:', error);
    }
  };

  const handleViewVideos = async (orderId: number) => {
    setSelectedOrderId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/videos`);
      const data = await res.json();
      setSelectedOrderVideos(data);
    } catch (error) {
      console.error('Error fetching videos:', error);
    }
  };

  const handleAddVideo = async () => {
    if (!newVideo.file_name || !selectedOrderId) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${selectedOrderId}/videos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newVideo)
      });

      if (res.ok) {
        setIsAddVideoOpen(false);
        setNewVideo({ video_path: '', file_name: '' });
        handleViewVideos(selectedOrderId);
        fetchOrders();
      }
    } catch (error) {
      console.error('Error adding video:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteVideo = async (videoId: number) => {
    if (!confirm('Bạn có chắc muốn xóa video này?')) return;
    if (!selectedOrderId) return;

    try {
      await fetch(`/api/orders/${selectedOrderId}/videos?videoId=${videoId}`, { 
        method: 'DELETE' 
      });
      handleViewVideos(selectedOrderId);
      fetchOrders();
    } catch (error) {
      console.error('Error deleting video:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto py-8 px-4">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold text-slate-900 mb-2 flex items-center gap-3">
                <Package className="h-10 w-10 text-blue-600" />
                Quản Lý Đơn Hàng Shopee
              </h1>
              <p className="text-slate-600">Quản lý đơn hàng và video đóng gói</p>
            </div>
            <Button 
              onClick={() => router.push('/scan-qr')} 
              size="lg"
              className="bg-purple-600 hover:bg-purple-700"
            >
              <QrCode className="h-5 w-5 mr-2" />
              Quét Mã Vận Đơn
            </Button>
          </div>
        </div>

        {/* Main Card */}
        <Card className="shadow-lg">
          <CardHeader>
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle className="text-2xl">Danh Sách Đơn Hàng</CardTitle>
                <CardDescription>Tổng cộng: {orders.length} đơn hàng</CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                <div className="relative flex-1 md:w-64">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="Tìm mã vận đơn, tên, SĐT..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && fetchOrders()}
                    className="pl-10"
                  />
                </div>
                <Button onClick={fetchOrders} variant="outline">
                  Tìm
                </Button>
                <Dialog open={isAddOrderOpen} onOpenChange={setIsAddOrderOpen}>
                  <DialogTrigger asChild>
                    <Button className="bg-blue-600 hover:bg-blue-700">
                      <Plus className="h-4 w-4 mr-2" />
                      Thêm Đơn Hàng
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Thêm Đơn Hàng Mới</DialogTitle>
                      <DialogDescription>Nhập thông tin đơn hàng từ Shopee</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div>
                        <label className="text-sm font-medium mb-2 block">Mã Vận Đơn *</label>
                        <Input
                          placeholder="VD: SPXVN123456789"
                          value={newOrder.tracking_code}
                          onChange={(e) => setNewOrder({ ...newOrder, tracking_code: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-2 block">Tên Khách Hàng</label>
                        <Input
                          placeholder="Nguyễn Văn A"
                          value={newOrder.customer_name}
                          onChange={(e) => setNewOrder({ ...newOrder, customer_name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-2 block">Số Điện Thoại</label>
                        <Input
                          placeholder="0912345678"
                          value={newOrder.phone}
                          onChange={(e) => setNewOrder({ ...newOrder, phone: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-2 block">Địa Chỉ</label>
                        <Input
                          placeholder="Số 25 Hà Kế Tấn, Phường Liệt, Hà Nội..."
                          value={newOrder.address}
                          onChange={(e) => setNewOrder({ ...newOrder, address: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-2 block">Thông Tin Đơn</label>
                        <Input
                          placeholder="Ghi chú về đơn hàng..."
                          value={newOrder.order_info}
                          onChange={(e) => setNewOrder({ ...newOrder, order_info: e.target.value })}
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setIsAddOrderOpen(false)}>
                        Hủy
                      </Button>
                      <Button onClick={handleAddOrder} disabled={loading || !newOrder.tracking_code}>
                        {loading ? 'Đang xử lý...' : 'Thêm'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {/* Edit Order Dialog */}
            <Dialog open={isEditOrderOpen} onOpenChange={setIsEditOrderOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Cập Nhật Thông Tin Đơn Hàng</DialogTitle>
                  <DialogDescription>
                    Mã vận đơn: <span className="font-mono font-semibold">{editOrder?.tracking_code}</span>
                  </DialogDescription>
                </DialogHeader>
                {editOrder && (
                  <div className="space-y-4 py-4">
                    <div>
                      <label className="text-sm font-medium mb-2 block">Tên Khách Hàng</label>
                      <Input
                        placeholder="Nguyễn Văn A"
                        value={editOrder.customer_name || ''}
                        onChange={(e) => setEditOrder({ ...editOrder, customer_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-2 block">Số Điện Thoại</label>
                      <Input
                        placeholder="0912345678"
                        value={editOrder.phone || ''}
                        onChange={(e) => setEditOrder({ ...editOrder, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-2 block">Địa Chỉ</label>
                      <Input
                        placeholder="Số 25 Hà Kế Tấn, Phường Liệt, Hà Nội..."
                        value={editOrder.address || ''}
                        onChange={(e) => setEditOrder({ ...editOrder, address: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-2 block">Thông Tin Đơn</label>
                      <Input
                        placeholder="Ghi chú về đơn hàng..."
                        value={editOrder.order_info || ''}
                        onChange={(e) => setEditOrder({ ...editOrder, order_info: e.target.value })}
                      />
                    </div>
                  </div>
                )}
                <DialogFooter>
                  <Button variant="outline" onClick={() => {
                    setIsEditOrderOpen(false);
                    setEditOrder(null);
                  }}>
                    Hủy
                  </Button>
                  <Button onClick={handleUpdateOrder} disabled={loading}>
                    {loading ? 'Đang xử lý...' : 'Cập Nhật'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="font-semibold">Mã Vận Đơn</TableHead>
                    <TableHead className="font-semibold">Khách Hàng</TableHead>
                    <TableHead className="font-semibold">Điện Thoại</TableHead>
                    <TableHead className="font-semibold">Video</TableHead>
                    <TableHead className="font-semibold">Ngày Tạo</TableHead>
                    <TableHead className="font-semibold text-right">Thao Tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-slate-500">
                        Chưa có đơn hàng nào. Hãy thêm đơn hàng mới!
                      </TableCell>
                    </TableRow>
                  ) : (
                    orders.map((order) => (
                      <TableRow key={order.id} className="hover:bg-slate-50">
                        <TableCell className="font-mono font-medium">{order.tracking_code}</TableCell>
                        <TableCell>{order.customer_name || '-'}</TableCell>
                        <TableCell>{order.phone || '-'}</TableCell>
                        <TableCell>
                          <Badge variant={order.video_count > 0 ? 'default' : 'secondary'}>
                            {order.video_count} video
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-slate-600">
                          <div className="flex flex-col">
                            <span className="font-medium">{new Date(order.created_at).toLocaleDateString('vi-VN')}</span>
                            <span className="text-xs text-slate-400">{new Date(order.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditOrder(order);
                                setIsEditOrderOpen(true);
                              }}
                              className="text-blue-600 hover:text-blue-700"
                            >
                              <Edit className="h-4 w-4 mr-1" />
                              Sửa
                            </Button>
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleViewVideos(order.id)}
                                >
                                  <Video className="h-4 w-4 mr-1" />
                                  Video
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-2xl">
                                <DialogHeader>
                                  <DialogTitle>Video Đóng Gói</DialogTitle>
                                  <DialogDescription>
                                    Mã vận đơn: <span className="font-mono font-semibold">{order.tracking_code}</span>
                                  </DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4 max-h-[500px] overflow-y-auto">
                                  {selectedOrderVideos.length === 0 ? (
                                    <p className="text-center text-slate-500 py-8">Chưa có video nào</p>
                                  ) : (
                                    selectedOrderVideos.map((video) => (
                                      <div key={video.id} className="border rounded-lg overflow-hidden bg-slate-50">
                                        {/* Video Player */}
                                        <div className="relative bg-black" style={{ aspectRatio: '16/9' }}>
                                          <video
                                            src={video.video_path}
                                            controls
                                            className="w-full h-full object-contain"
                                            preload="metadata"
                                          >
                                            <source src={video.video_path} type="video/webm" />
                                            Trình duyệt không hỗ trợ video.
                                          </video>
                                        </div>
                                        
                                        {/* Video Info & Actions */}
                                        <div className="p-3 bg-white">
                                          <div className="flex items-start justify-between gap-3">
                                            <div className="flex-1 min-w-0">
                                              <div className="flex items-center gap-2 mb-1">
                                                <Play className="h-4 w-4 text-blue-600 flex-shrink-0" />
                                                <p className="font-medium text-sm truncate">{video.file_name}</p>
                                              </div>
                                              <p className="text-xs text-slate-500 truncate">{video.video_path}</p>
                                              <p className="text-xs text-slate-400 mt-1">
                                                📅 {new Date(video.created_at).toLocaleString('vi-VN')}
                                              </p>
                                            </div>
                                            <div className="flex gap-1 flex-shrink-0">
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                  const a = document.createElement('a');
                                                  a.href = video.video_path;
                                                  a.download = video.file_name;
                                                  document.body.appendChild(a);
                                                  a.click();
                                                  document.body.removeChild(a);
                                                }}
                                                title="Tải xuống"
                                              >
                                                <Download className="h-4 w-4 text-green-600" />
                                              </Button>
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                  if (confirm('Bạn có chắc muốn xóa video này?')) {
                                                    handleDeleteVideo(video.id);
                                                  }
                                                }}
                                                title="Xóa video"
                                              >
                                                <Trash2 className="h-4 w-4 text-red-500" />
                                              </Button>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    ))
                                  )}
                                </div>
                                <DialogFooter>
                                  <Dialog open={isAddVideoOpen} onOpenChange={setIsAddVideoOpen}>
                                    <DialogTrigger asChild>
                                      <Button>
                                        <Plus className="h-4 w-4 mr-2" />
                                        Thêm Video
                                      </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                      <DialogHeader>
                                        <DialogTitle>Thêm Video Đóng Gói</DialogTitle>
                                      </DialogHeader>
                                      <div className="space-y-4 py-4">
                                        <div>
                                          <label className="text-sm font-medium mb-2 block">Tên File *</label>
                                          <Input
                                            placeholder="video_dongoi_123.mp4"
                                            value={newVideo.file_name}
                                            onChange={(e) => setNewVideo({ ...newVideo, file_name: e.target.value })}
                                          />
                                        </div>
                                        <div>
                                          <label className="text-sm font-medium mb-2 block">Đường Dẫn</label>
                                          <Input
                                            placeholder="/videos/dongoi_123.mp4"
                                            value={newVideo.video_path}
                                            onChange={(e) => setNewVideo({ ...newVideo, video_path: e.target.value })}
                                          />
                                        </div>
                                      </div>
                                      <DialogFooter>
                                        <Button variant="outline" onClick={() => setIsAddVideoOpen(false)}>
                                          Hủy
                                        </Button>
                                        <Button onClick={handleAddVideo} disabled={loading || !newVideo.file_name}>
                                          {loading ? 'Đang xử lý...' : 'Thêm'}
                                        </Button>
                                      </DialogFooter>
                                    </DialogContent>
                                  </Dialog>
                                </DialogFooter>
                              </DialogContent>
                            </Dialog>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteOrder(order.id)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
