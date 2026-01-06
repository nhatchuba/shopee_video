'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, QrCode, Video, CheckCircle, ArrowLeft, StopCircle } from 'lucide-react';

type RecordingStep = 'scan' | 'ready' | 'recording' | 'completed';

interface CameraDevice {
  deviceId: string;
  label: string;
}

interface OrderInfo {
  id: number;
  tracking_code: string;
  customer_name: string | null;
  phone: string | null;
  address: string | null;
  order_info: string | null;
  video_count: number;
  created_at: string;
  updated_at: string;
}

export default function RecordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState<RecordingStep>('scan');
  const [trackingCode, setTrackingCode] = useState('');
  const [orderInfo, setOrderInfo] = useState<OrderInfo | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [currentDateTime, setCurrentDateTime] = useState(new Date());
  const [uploading, setUploading] = useState(false);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<string>('');

  const qrScannerRef = useRef<Html5Qrcode | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const animationFrameRef = useRef<number | null>(null);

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

    // Check if tracking_code is provided in URL params
    const trackingCodeParam = searchParams.get('tracking_code');
    if (trackingCodeParam) {
      setTrackingCode(trackingCodeParam);
      // Fetch order info
      fetch(`/api/orders?search=${encodeURIComponent(trackingCodeParam)}`)
        .then(res => res.json())
        .then(orders => {
          if (orders.length > 0) {
            setOrderInfo(orders[0]);
          }
          setStep('ready');
        })
        .catch(error => {
          console.error('Error fetching order:', error);
          setStep('ready');
        });
    }

    return () => {
      stopQrScanner();
      stopRecording();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const startQrScanner = async () => {
    try {
      setIsScanning(true);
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
          setTrackingCode(decodedText);
          if (qrScannerRef.current) {
            qrScannerRef.current.stop().then(async () => {
              qrScannerRef.current?.clear();
              qrScannerRef.current = null;
              setIsScanning(false);
              
              // Fetch order info or create new order
              try {
                const response = await fetch(`/api/orders?search=${encodeURIComponent(decodedText)}`);
                if (response.ok) {
                  const orders = await response.json();
                  if (orders.length > 0) {
                    setOrderInfo(orders[0]);
                  } else {
                    // Auto-create new order
                    const createResponse = await fetch('/api/orders', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ tracking_code: decodedText })
                    });
                    if (createResponse.ok) {
                      // Fetch the newly created order
                      const newOrderResponse = await fetch(`/api/orders?search=${encodeURIComponent(decodedText)}`);
                      const newOrders = await newOrderResponse.json();
                      if (newOrders.length > 0) {
                        setOrderInfo(newOrders[0]);
                      }
                    }
                  }
                }
              } catch (error) {
                console.error('Error fetching order info:', error);
                setOrderInfo(null);
              }
              
              setStep('ready');
            }).catch((error) => {
              console.error('Error stopping scanner:', error);
              setIsScanning(false);
              setStep('ready');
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

  const startVideoRecording = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    const getUserMedia = async () => {
      try {
        let stream: MediaStream | null = null;
        
        if (selectedCamera) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { deviceId: { exact: selectedCamera }, width: 1280, height: 720 },
              audio: true
            });
          } catch (error) {
            console.error('Error with audio, trying without:', error);
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: { deviceId: { exact: selectedCamera }, width: 1280, height: 720 },
                audio: false
              });
            } catch (error2) {
              console.error('Error with selected camera, trying default:', error2);
              stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 1280, height: 720 },
                audio: false
              });
            }
          }
        } else {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: 'environment' }, width: 1280, height: 720 },
              audio: true
            });
          } catch (error) {
            console.log('Error with environment camera, trying any camera without audio...');
            stream = await navigator.mediaDevices.getUserMedia({
              video: { width: 1280, height: 720 },
              audio: false
            });
          }
        }

        if (!stream) {
          throw new Error('Could not access camera');
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }

        // Wait for video to start playing
        await new Promise((resolve) => {
          if (videoRef.current) {
            videoRef.current.onloadedmetadata = () => {
              resolve(true);
            };
          } else {
            resolve(true);
          }
        });

        // Get canvas stream
        if (!canvasRef.current) {
          throw new Error('Canvas not available');
        }

        const canvasStream = canvasRef.current.captureStream(30); // 30 FPS
        
        // Add audio track from original stream if available
        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length > 0) {
          canvasStream.addTrack(audioTracks[0]);
        }

        const mediaRecorder = new MediaRecorder(canvasStream, {
          mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') 
            ? 'video/webm;codecs=vp9' 
            : 'video/webm'
        });

        chunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          setRecordedBlob(blob);
          setIsRecording(false);
          setStep('completed');
          
          // Auto-download video file
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const customerName = orderInfo?.customer_name ? `_${orderInfo.customer_name.replace(/\s+/g, '_')}` : '';
          a.download = `video_${trackingCode}${customerName}_${Date.now()}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          
          // Auto-save to server
          setTimeout(() => {
            handleAutoSave(blob);
          }, 500);
        };

        mediaRecorderRef.current = mediaRecorder;
        mediaRecorder.start();
        setIsRecording(true);

        // Start canvas overlay drawing
        drawOverlay();

        setRecordingTime(0);
        timerRef.current = setInterval(() => {
          setRecordingTime(prev => prev + 1);
          setCurrentDateTime(new Date());
        }, 1000);

      } catch (error) {
        console.error('Error starting video recording:', error);
        alert('Không thể khởi động camera để quay video. Vui lòng cho phép truy cập camera và microphone.');
      }
    };

    getUserMedia();
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDateTime = (date: Date) => {
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    const seconds = date.getSeconds().toString().padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
  };

  const drawOverlay = () => {
    if (!canvasRef.current || !videoRef.current || !isRecording) return;
    
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return;

    // Set canvas size to match video
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    // Draw video frame
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Draw overlays
    ctx.font = 'bold 24px Arial';
    ctx.textBaseline = 'top';

    // REC indicator (top-left)
    ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
    ctx.fillRect(20, 20, 120, 40);
    ctx.fillStyle = 'white';
    ctx.fillText(`● REC ${formatTime(recordingTime)}`, 30, 28);

    // Date/Time (top-right)
    const dateTimeText = formatDateTime(currentDateTime);
    const dateTimeWidth = ctx.measureText(dateTimeText).width;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(canvas.width - dateTimeWidth - 30, 20, dateTimeWidth + 20, 40);
    ctx.fillStyle = 'white';
    ctx.fillText(dateTimeText, canvas.width - dateTimeWidth - 20, 28);

    // Tracking code (bottom-left)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(20, canvas.height - 60, 300, 40);
    ctx.fillStyle = 'white';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(trackingCode, 30, canvas.height - 50);

    // Continue animation
    animationFrameRef.current = requestAnimationFrame(drawOverlay);
  };

  const handleAutoSave = async (blob: Blob) => {
    if (!blob || !trackingCode) return;

    setUploading(true);

    try {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        const customerName = orderInfo?.customer_name ? `_${orderInfo.customer_name.replace(/\s+/g, '_')}` : '';
        const fileName = `video_${trackingCode}${customerName}_${Date.now()}.webm`;

        const response = await fetch('/api/videos/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tracking_code: trackingCode,
            video_data: base64data,
            file_name: fileName,
            file_size: blob.size,
            duration: recordingTime
          })
        });

        if (response.ok) {
          alert(`✓ Video đã tự động lưu vào hệ thống và tải về máy cho mã vận đơn: ${trackingCode}`);
        } else {
          const error = await response.json();
          alert(`⚠ Lỗi lưu vào hệ thống: ${error.error || 'Không thể lưu video'}\nNhưng file đã được tải về máy.`);
        }
        setUploading(false);
      };
    } catch (error) {
      console.error('Error saving video:', error);
      alert('⚠ Có lỗi khi lưu vào hệ thống, nhưng file đã được tải về máy.');
      setUploading(false);
    }
  };

  const handleManualDownload = () => {
    if (!recordedBlob || !trackingCode) return;
    
    const url = URL.createObjectURL(recordedBlob);
    const a = document.createElement('a');
    a.href = url;
    const customerName = orderInfo?.customer_name ? `_${orderInfo.customer_name.replace(/\s+/g, '_')}` : '';
    a.download = `video_${trackingCode}${customerName}_${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
              <Camera className="h-6 w-6 text-blue-600" />
              Quay Video Đóng Gói
            </CardTitle>
            <CardDescription>
              {step === 'scan' && 'Quét mã QR trên đơn hàng'}
              {step === 'ready' && `Sẵn sàng quay video cho: ${trackingCode}`}
              {step === 'recording' && `Đang quay video cho: ${trackingCode}`}
              {step === 'completed' && 'Video đã hoàn thành'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-center justify-center gap-4 mb-6">
              <div className="flex items-center gap-2">
                <Badge variant={step === 'scan' ? 'default' : 'secondary'}>
                  <QrCode className="h-3 w-3 mr-1" />
                  Quét QR
                </Badge>
              </div>
              <div className="w-8 h-0.5 bg-slate-300"></div>
              <div className="flex items-center gap-2">
                <Badge variant={step === 'ready' || step === 'recording' ? 'default' : 'secondary'}>
                  <Video className="h-3 w-3 mr-1" />
                  Quay Video
                </Badge>
              </div>
              <div className="w-8 h-0.5 bg-slate-300"></div>
              <div className="flex items-center gap-2">
                <Badge variant={step === 'completed' ? 'default' : 'secondary'}>
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Hoàn Thành
                </Badge>
              </div>
            </div>

            {step === 'scan' && (
              <div className="space-y-4">
                {cameras.length > 1 && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Chọn Camera:</label>
                    <select
                      value={selectedCamera}
                      onChange={(e) => setSelectedCamera(e.target.value)}
                      disabled={isScanning}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {cameras.map((camera) => (
                        <option key={camera.deviceId} value={camera.deviceId}>
                          {camera.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div id="qr-reader" className="w-full rounded-lg overflow-hidden border-2 border-dashed border-slate-300" style={{ minHeight: '300px' }}></div>
                
                {!isScanning ? (
                  <Button onClick={startQrScanner} className="w-full" size="lg">
                    <QrCode className="h-5 w-5 mr-2" />
                    Bắt Đầu Quét QR
                  </Button>
                ) : (
                  <Button onClick={stopQrScanner} variant="outline" className="w-full" size="lg">
                    Hủy Quét
                  </Button>
                )}

                <p className="text-sm text-slate-500 text-center">
                  Đưa mã QR vào khung hình để quét
                </p>
              </div>
            )}

            {step === 'ready' && (
              <div className="space-y-4">
                {cameras.length > 1 && (
                  <div className="space-y-2 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <label className="text-sm font-semibold text-blue-900 flex items-center gap-2">
                      <Camera className="h-4 w-4" />
                      Chọn Camera Để Quay Video:
                    </label>
                    <select
                      value={selectedCamera}
                      onChange={(e) => setSelectedCamera(e.target.value)}
                      className="w-full px-3 py-2 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    >
                      {cameras.map((camera) => (
                        <option key={camera.deviceId} value={camera.deviceId}>
                          {camera.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                
                <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
                  <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-3" />
                  <p className="text-lg font-semibold text-green-900 mb-2">
                    ✓ Quét QR thành công!
                  </p>
                  <p className="text-sm text-green-700 mb-1">
                    Mã vận đơn: <span className="font-mono font-bold">{trackingCode}</span>
                  </p>
                  
                  {orderInfo ? (
                    <div className="mt-4 p-4 bg-white rounded-lg text-left space-y-3 border border-slate-200 shadow-sm">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                        <p className="text-xs font-bold text-slate-600 uppercase tracking-wide">📦 Thông tin đơn hàng</p>
                        <Badge variant="outline" className="text-xs">ID: {orderInfo.id}</Badge>
                      </div>
                      
                      <div className="space-y-2">
                        {orderInfo.customer_name ? (
                          <div className="flex items-start gap-2">
                            <span className="text-base">👤</span>
                            <div className="flex-1">
                              <p className="text-xs text-slate-500">Tên khách hàng</p>
                              <p className="text-sm font-semibold text-slate-900">{orderInfo.customer_name}</p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">Chưa có tên khách hàng</p>
                        )}
                        
                        {orderInfo.phone ? (
                          <div className="flex items-start gap-2">
                            <span className="text-base">📞</span>
                            <div className="flex-1">
                              <p className="text-xs text-slate-500">Số điện thoại</p>
                              <p className="text-sm font-semibold text-slate-900">{orderInfo.phone}</p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">Chưa có số điện thoại</p>
                        )}
                        
                        {orderInfo.address ? (
                          <div className="flex items-start gap-2">
                            <span className="text-base">📍</span>
                            <div className="flex-1">
                              <p className="text-xs text-slate-500">Địa chỉ giao hàng</p>
                              <p className="text-sm font-medium text-slate-800 leading-relaxed">{orderInfo.address}</p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">Chưa có địa chỉ</p>
                        )}
                        
                        {orderInfo.order_info && (
                          <div className="flex items-start gap-2">
                            <span className="text-base">📝</span>
                            <div className="flex-1">
                              <p className="text-xs text-slate-500">Ghi chú đơn hàng</p>
                              <p className="text-sm font-medium text-slate-800 leading-relaxed">{orderInfo.order_info}</p>
                            </div>
                          </div>
                        )}
                      </div>
                      
                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                        <div className="flex items-center gap-4 text-xs text-slate-500">
                          <span>🎥 Video: <span className="font-semibold text-slate-700">{orderInfo.video_count}</span></span>
                          <span>📅 Tạo: <span className="font-medium">{new Date(orderInfo.created_at + 'Z').toLocaleDateString('vi-VN')}</span></span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 p-4 bg-blue-50 border border-blue-300 rounded-lg">
                      <p className="text-sm font-semibold text-blue-900 mb-1">
                        ✓ Đơn hàng mới đã được tạo tự động
                      </p>
                      <p className="text-xs text-blue-700">
                        Đơn hàng đã được lưu vào hệ thống. Bạn có thể cập nhật thông tin khách hàng sau.
                      </p>
                    </div>
                  )}
                  
                  <p className="text-sm text-green-600 mt-3">
                    Bấm nút bên dưới để bắt đầu quay video đóng gói
                  </p>
                </div>

                <Button 
                  onClick={() => {
                    setStep('recording');
                    startVideoRecording();
                  }} 
                  className="w-full bg-red-600 hover:bg-red-700" 
                  size="lg"
                >
                  <Camera className="h-5 w-5 mr-2" />
                  Bắt Đầu Quay Video
                </Button>

                <Button 
                  onClick={() => {
                    setStep('scan');
                    setTrackingCode('');
                    setOrderInfo(null);
                  }} 
                  variant="outline"
                  className="w-full"
                >
                  Quét Lại QR
                </Button>
              </div>
            )}

            {step === 'recording' && (
              <div className="space-y-4">
                <div className="relative rounded-lg overflow-hidden bg-black" style={{ aspectRatio: '16/9' }}>
                  {/* Hidden video element for camera stream */}
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="hidden"
                  />
                  {/* Canvas for recording with overlay */}
                  <canvas
                    ref={canvasRef}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm font-medium text-blue-900">
                    Mã vận đơn: <span className="font-mono font-bold">{trackingCode}</span>
                  </p>
                  {orderInfo?.customer_name && (
                    <p className="text-sm text-blue-700 mt-1">
                      Khách hàng: {orderInfo.customer_name}
                    </p>
                  )}
                </div>

                {isRecording && (
                  <Button onClick={stopRecording} variant="destructive" className="w-full" size="lg">
                    <StopCircle className="h-5 w-5 mr-2" />
                    Dừng Quay
                  </Button>
                )}
              </div>
            )}

            {step === 'completed' && recordedBlob && (
              <div className="space-y-4">
                <div className="rounded-lg overflow-hidden bg-black" style={{ aspectRatio: '16/9' }}>
                  <video
                    src={URL.createObjectURL(recordedBlob)}
                    controls
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-2">
                  <p className="text-sm font-medium text-green-900">
                    {uploading ? '⏳ Đang tự động lưu video...' : '✓ Video đã quay xong và tự động lưu'}
                  </p>
                  <p className="text-sm text-green-700">
                    Mã vận đơn: <span className="font-mono font-bold">{trackingCode}</span>
                  </p>
                  <p className="text-sm text-green-700">
                    Thời lượng: {formatTime(recordingTime)}
                  </p>
                  <p className="text-sm text-green-700">
                    Kích thước: {(recordedBlob.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                  {!uploading && (
                    <p className="text-xs text-green-600 pt-2 border-t border-green-200">
                      📥 Video đã được tải về máy và lưu vào hệ thống
                    </p>
                  )}
                </div>

                <div className="flex gap-2">
                  <Button 
                    onClick={handleManualDownload}
                    variant="outline"
                    className="flex-1"
                    size="lg"
                    disabled={uploading}
                  >
                    Tải Lại Video
                  </Button>
                  <Button 
                    onClick={() => {
                      setStep('scan');
                      setTrackingCode('');
                      setOrderInfo(null);
                      setRecordedBlob(null);
                      setRecordingTime(0);
                    }} 
                    disabled={uploading}
                    className="flex-1"
                    size="lg"
                  >
                    Quay Đơn Mới
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
