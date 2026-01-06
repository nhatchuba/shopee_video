'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCode, ArrowLeft, CheckCircle } from 'lucide-react';

interface CameraDevice {
  deviceId: string;
  label: string;
}

export default function ScanQRPage() {
  const router = useRouter();
  const [scanMode, setScanMode] = useState<'camera' | 'file'>('camera');
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<string>('');
  const [scannedCode, setScannedCode] = useState<string>('');
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'warning' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const qrScannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const getCameras = async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ video: true });
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices
          .filter(device => device.kind === 'videoinput')
          .map(device => ({
            deviceId: device.deviceId,
            label: device.label || `Camera ${device.deviceId.slice(0, 5)}`
          }));
        setCameras(videoDevices);
        if (videoDevices.length > 0) {
          setSelectedCamera(videoDevices[0].deviceId);
        }
      } catch (error) {
        console.error('Error getting cameras:', error);
      }
    };
    
    getCameras();

    return () => {
      stopQrScanner();
    };
  }, []);

  const startQrScanner = async () => {
    try {
      setIsScanning(true);
      setStatus('scanning');
      setMessage('Đang quét mã QR...');
      
      const html5QrCode = new Html5Qrcode('qr-reader');
      qrScannerRef.current = html5QrCode;

      const cameraConfig = selectedCamera ? selectedCamera : { facingMode: { ideal: 'environment' } };

      await html5QrCode.start(
        cameraConfig,
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        (decodedText) => {
          setScannedCode(decodedText);
          if (qrScannerRef.current) {
            qrScannerRef.current.stop().then(async () => {
              qrScannerRef.current?.clear();
              qrScannerRef.current = null;
              setIsScanning(false);
              
              // Auto-create order
              try {
                setStatus('scanning');
                setMessage('Đang lưu mã vận đơn...');
                
                const response = await fetch('/api/orders', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ tracking_code: decodedText })
                });

                if (response.ok) {
                  setStatus('success');
                  setMessage(`✓ Đã thêm mã vận đơn: ${decodedText}`);
                  
                  // Auto redirect after 1.5 seconds
                  setTimeout(() => {
                    router.push('/');
                  }, 1500);
                } else {
                  const error = await response.json();
                  if (error.error?.includes('UNIQUE constraint failed') || error.error?.includes('already exists')) {
                    setStatus('warning');
                    setMessage(`⚠ Mã vận đơn đã tồn tại: ${decodedText}`);
                    setTimeout(() => {
                      router.push('/');
                    }, 1500);
                  } else {
                    setStatus('error');
                    setMessage(`❌ Lỗi: ${error.error || 'Không thể lưu mã vận đơn'}`);
                    setTimeout(() => {
                      setStatus('idle');
                      setMessage('');
                    }, 3000);
                  }
                }
              } catch (error) {
                console.error('Error creating order:', error);
                setStatus('error');
                setMessage('Có lỗi xảy ra khi lưu mã vận đơn');
              }
            }).catch((error) => {
              console.error('Error stopping scanner:', error);
              setIsScanning(false);
              setStatus('error');
              setMessage('Lỗi khi dừng camera');
            });
          }
        },
        (error) => {
          // Silent
        }
      );
    } catch (error) {
      console.error('Error starting QR scanner:', error);
      alert('Không thể khởi động camera để quét QR. Vui lòng cho phép truy cập camera.');
      setIsScanning(false);
      setStatus('error');
      setMessage('Không thể khởi động camera');
    }
  };

  const stopQrScanner = () => {
    if (qrScannerRef.current) {
      qrScannerRef.current.stop()
        .then(() => {
          qrScannerRef.current?.clear();
          qrScannerRef.current = null;
          setIsScanning(false);
        })
        .catch((error) => {
          console.error('Error stopping QR scanner:', error);
          qrScannerRef.current = null;
          setIsScanning(false);
        });
    } else {
      setIsScanning(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setStatus('scanning');
      setMessage('Đang quét mã QR từ ảnh...');

      const html5QrCode = new Html5Qrcode('qr-reader');
      
      const decodedText = await html5QrCode.scanFile(file, true);
      setScannedCode(decodedText);
      
      // Auto-create order
      try {
        setMessage('Đang lưu mã vận đơn...');
        
        const response = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tracking_code: decodedText })
        });

        if (response.ok) {
          setStatus('success');
          setMessage(`✓ Đã thêm mã vận đơn: ${decodedText}`);
          
          setTimeout(() => {
            router.push('/');
          }, 1500);
        } else {
          const error = await response.json();
          if (error.error?.includes('UNIQUE constraint failed') || error.error?.includes('already exists')) {
            setStatus('warning');
            setMessage(`⚠ Mã vận đơn đã tồn tại: ${decodedText}`);
            setTimeout(() => {
              router.push('/');
            }, 1500);
          } else {
            setStatus('error');
            setMessage(`❌ Lỗi: ${error.error || 'Không thể lưu mã vận đơn'}`);
            setTimeout(() => {
              setStatus('idle');
              setMessage('');
            }, 3000);
          }
        }
      } catch (error) {
        console.error('Error creating order:', error);
        setStatus('error');
        setMessage('Có lỗi xảy ra khi lưu mã vận đơn');
        setTimeout(() => {
          setStatus('idle');
          setMessage('');
        }, 3000);
      }
    } catch (error) {
      console.error('Error scanning file:', error);
      setStatus('error');
      setMessage('Không tìm thấy mã QR trong ảnh');
      setTimeout(() => {
        setStatus('idle');
        setMessage('');
      }, 3000);
    }
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto py-8 px-4">
        <div className="mb-6">
          <Button variant="ghost" onClick={() => router.push('/')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Quay lại
          </Button>
        </div>

        <Card className="max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle className="text-2xl flex items-center gap-2">
              <QrCode className="h-6 w-6 text-purple-600" />
              Quét Mã Vận Đơn
            </CardTitle>
            <CardDescription>
              Quét mã QR trên phiếu giao hàng để tự động thêm vào danh sách
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Scan Mode Toggle */}
            <div className="flex gap-2 p-1 bg-slate-100 rounded-lg">
              <button
                onClick={() => {
                  setScanMode('camera');
                  stopQrScanner();
                  setStatus('idle');
                  setMessage('');
                }}
                className={`flex-1 py-2 px-4 rounded-md font-medium transition-all ${
                  scanMode === 'camera'
                    ? 'bg-white text-purple-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                📷 Quét từ Camera
              </button>
              <button
                onClick={() => {
                  setScanMode('file');
                  stopQrScanner();
                  setStatus('idle');
                  setMessage('');
                }}
                className={`flex-1 py-2 px-4 rounded-md font-medium transition-all ${
                  scanMode === 'file'
                    ? 'bg-white text-purple-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🖼️ Tải Ảnh Lên
              </button>
            </div>

            {/* Status Badge */}
            {status !== 'idle' && (
              <div className="flex justify-center">
                <Badge 
                  variant={
                    status === 'success' ? 'default' : 
                    status === 'warning' ? 'secondary' : 
                    status === 'error' ? 'destructive' : 
                    'secondary'
                  }
                  className={`py-2 px-4 ${
                    status === 'warning' ? 'bg-yellow-100 text-yellow-800 border-yellow-300' : ''
                  }`}
                >
                  {message}
                </Badge>
              </div>
            )}

            {/* Camera Selection */}
            {scanMode === 'camera' && cameras.length > 1 && status !== 'success' && status !== 'warning' && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Chọn Camera:</label>
                <select
                  value={selectedCamera}
                  onChange={(e) => setSelectedCamera(e.target.value)}
                  disabled={isScanning}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {cameras.map((camera) => (
                    <option key={camera.deviceId} value={camera.deviceId}>
                      {camera.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Camera QR Scanner */}
            {scanMode === 'camera' && status !== 'success' && status !== 'warning' && (
              <>
                <div id="qr-reader" className="w-full rounded-lg overflow-hidden border-2 border-dashed border-slate-300" style={{ minHeight: '300px' }}></div>
                
                {!isScanning ? (
                  <Button onClick={startQrScanner} className="w-full bg-purple-600 hover:bg-purple-700" size="lg">
                    <QrCode className="h-5 w-5 mr-2" />
                    Bắt Đầu Quét QR
                  </Button>
                ) : (
                  <Button onClick={stopQrScanner} variant="outline" className="w-full" size="lg">
                    Hủy Quét
                  </Button>
                )}

                <p className="text-sm text-slate-500 text-center">
                  Đưa mã QR trên phiếu giao hàng vào khung hình
                </p>
              </>
            )}

            {/* File Upload Mode */}
            {scanMode === 'file' && status !== 'success' && status !== 'warning' && (
              <div className="space-y-4">
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-lg overflow-hidden border-2 border-dashed border-purple-300 bg-purple-50 hover:bg-purple-100 cursor-pointer transition-colors"
                  style={{ minHeight: '300px' }}
                >
                  <div className="flex flex-col items-center justify-center h-full p-8 text-center">
                    <div className="w-20 h-20 bg-purple-200 rounded-full flex items-center justify-center mb-4">
                      <span className="text-4xl">🖼️</span>
                    </div>
                    <p className="text-lg font-semibold text-purple-900 mb-2">
                      Chọn ảnh chứa mã QR
                    </p>
                    <p className="text-sm text-purple-600 mb-4">
                      Ảnh chụp màn hình hoặc ảnh từ thư viện
                    </p>
                    <Button 
                      type="button"
                      className="bg-purple-600 hover:bg-purple-700"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                    >
                      📁 Chọn Ảnh
                    </Button>
                  </div>
                </div>
                
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />

                <p className="text-sm text-slate-500 text-center">
                  Hỗ trợ: JPG, PNG, WebP - Ảnh chụp màn hình từ điện thoại/máy tính
                </p>
              </div>
            )}

            {/* Hidden QR Reader for File Scan */}
            <div id="qr-reader" className="hidden"></div>

            {/* Success/Warning Message */}
            {(status === 'success' || status === 'warning') && (
              <div className={`${
                status === 'success' ? 'bg-green-50 border-green-200' : 'bg-yellow-50 border-yellow-200'
              } border rounded-lg p-8 text-center`}>
                <CheckCircle className={`h-16 w-16 ${
                  status === 'success' ? 'text-green-600' : 'text-yellow-600'
                } mx-auto mb-4`} />
                <p className={`text-lg font-semibold ${
                  status === 'success' ? 'text-green-900' : 'text-yellow-900'
                } mb-2`}>
                  {status === 'success' ? '✓ Quét thành công!' : '⚠ Mã đã tồn tại'}
                </p>
                <p className={`text-sm ${
                  status === 'success' ? 'text-green-700' : 'text-yellow-700'
                } mb-4`}>
                  Mã vận đơn: <span className="font-mono font-bold">{scannedCode}</span>
                </p>
                <p className={`text-xs ${
                  status === 'success' ? 'text-green-600' : 'text-yellow-600'
                }`}>
                  Đang chuyển về trang chính...
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
