'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCode, ArrowLeft, CheckCircle, Video as VideoIcon } from 'lucide-react';

// Import từ các module đã tách
import { formatTime, formatDate, formatDateTime } from './utils/formatters';
import { getCameras, speak } from './utils/helpers';
import { saveToHistory, isRecentlyRecorded } from './utils/localStorage';
import type { RecordingSession, Step, CameraDevice } from './types';

type WorkflowStep = 'scan' | 'recording' | 'preview';

export default function RecordFlowPage() {
  const router = useRouter();
  const [step, setStep] = useState<WorkflowStep>('scan');
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<string>('');
  const [selectedCameraLabel, setSelectedCameraLabel] = useState<string>(''); // Store camera label
  const [isScanning, setIsScanning] = useState(false);
  const [currentTrackingCode, setCurrentTrackingCode] = useState('');
  const [recordingTime, setRecordingTime] = useState(0);
  const [queue, setQueue] = useState<RecordingSession[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [currentDateTime, setCurrentDateTime] = useState(new Date());
  const [tempVideo, setTempVideo] = useState<RecordingSession | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingStartTime, setRecordingStartTime] = useState<Date | null>(null);

  const qrScannerRef = useRef<Html5Qrcode | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const qrCameraStreamRef = useRef<MediaStream | null>(null); // Store QR scanner stream
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const usedCameraLabelRef = useRef<string>(''); // Store camera label in ref for immediate access
  const drawFrameCountRef = useRef<number>(0); // Frame counter for debugging

  // Function to get available cameras (excluding built-in ones)
  const getCameras = async () => {
    try {
      // Check if mediaDevices API is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.warn('MediaDevices API not supported');
        return [];
      }
      
      await navigator.mediaDevices.getUserMedia({ video: true });
      const devices = await navigator.mediaDevices.enumerateDevices();
      
      // Log ALL cameras for debugging
      const allVideoCameras = devices.filter(device => device.kind === 'videoinput');
      console.log('📹 ALL cameras detected:', allVideoCameras.map(d => d.label));
      
      const videoDevices = allVideoCameras
        .map(device => {
          const label = device.label.toLowerCase();
          
          // PRIORITY: USB cameras (including phones as webcam) - KEEP THESE
          const isUSB = label.includes('usb') || 
                       label.includes('pixel') ||
                       label.includes('android') ||
                       label.includes('phone') ||
                       label.includes('mobile');
          
          // Built-in laptop cameras - REMOVE THESE
          const isBuiltIn = label.includes('integrated') || 
                          label.includes('facetime') ||
                          label.includes('built-in') ||
                          label.includes('internal') ||
                          label.includes('laptop') ||
                          label.includes('hd webcam') ||
                          label.includes('hp truevision') ||
                          label.includes('hp webcam') ||
                          label.includes('dell webcam') ||
                          label.includes('lenovo') ||
                          label.includes('asus webcam') ||
                          label.includes('acer crystaleye') ||
                          label.includes('front camera');
          
          console.log(`🔍 Camera: "${device.label}" - isUSB: ${isUSB}, isBuiltIn: ${isBuiltIn}`);
          
          return {
            deviceId: device.deviceId,
            label: device.label || `Camera ${device.deviceId.slice(0, 5)}`,
            isUSB,
            isBuiltIn,
            priority: isUSB ? 1 : (isBuiltIn ? 999 : 50) // USB = highest priority
          };
        })
        // Remove built-in cameras
        .filter(device => !device.isBuiltIn)
        // Sort by priority (USB cameras first)
        .sort((a, b) => a.priority - b.priority)
        .map(device => ({
          deviceId: device.deviceId,
          label: device.label
        }));
      
      console.log('✅ Filtered external cameras:', videoDevices.length, videoDevices);
      
      // If no external cameras, show detailed error
      if (videoDevices.length === 0) {
        console.error('❌ No external cameras found!');
        console.error('All cameras:', allVideoCameras.map(d => d.label));
        throw new Error('Không tìm thấy webcam ngoài hoặc điện thoại ở chế độ webcam.\n\nCamera phát hiện: ' + allVideoCameras.map(d => d.label).join(', '));
      }
      
      return videoDevices;
    } catch (error) {
      console.error('Error getting cameras:', error);
      return [];
    }
  };

  useEffect(() => {
    const loadCameras = async () => {
      const videoDevices = await getCameras();
      setCameras(videoDevices);
      
      if (videoDevices.length > 0 && !selectedCamera) {
        setSelectedCamera(videoDevices[0].deviceId);
      }
    };
    
    loadCameras();

    // Listen for device changes (camera plugged in/out)
    const handleDeviceChange = () => {
      console.log('Camera device changed, refreshing list...');
      getCameras();
    };
    
    // Check if mediaDevices API supports addEventListener
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    }

    return () => {
      if (navigator.mediaDevices && navigator.mediaDevices.removeEventListener) {
        navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      }
      stopQrScanner();
      stopRecording();
    };
  }, []);

  // Auto-start QR scanner when returning to scan step
  useEffect(() => {
    if (step === 'scan' && !isScanning) {
      // Wait for DOM to be ready
      const timer = setTimeout(() => {
        const qrReaderElement = document.getElementById('qr-reader');
        if (qrReaderElement && cameras.length > 0) {
          console.log('🎥 Auto-starting QR scanner...');
          startQrScanner().catch(error => {
            console.error('Failed to auto-start QR scanner:', error);
          });
        } else {
          console.log('⏳ QR element or cameras not ready:', { 
            hasElement: !!qrReaderElement, 
            cameraCount: cameras.length 
          });
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [step, cameras, isScanning]);

  const speak = (text: string) => {
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'vi-VN';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      
      utterance.onerror = (event) => {
        console.warn('Speech synthesis error (ignored):', event.error);
      };
      
      utterance.onstart = () => {
        console.log('Speaking:', text);
      };
      
      speechSynthesis.speak(utterance);
    } catch (error) {
      console.warn('Error in speak() (ignored):', error);
    }
  };

  const formatDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}${month}${year}`;
  };

  const startQrScanner = async () => {
    try {
      setIsScanning(true);
      
      // Check if mediaDevices is supported
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Trình duyệt không hỗ trợ camera streaming');
      }
      
      // Check if QR reader element exists
      const qrReaderElement = document.getElementById('qr-reader');
      if (!qrReaderElement) {
        throw new Error('Không tìm thấy element QR scanner');
      }
      
      // Try to get camera permission and refresh cameras list
      try {
        await navigator.mediaDevices.getUserMedia({ video: true });
        
        // Use the getCameras function to ensure consistent filtering
        const videoDevices = await getCameras();
        console.log('🎥 Filtered cameras for QR scanner:', videoDevices);
        
        if (videoDevices.length === 0) {
          throw new Error('Không tìm thấy camera ngoài. Vui lòng kết nối webcam rời!');
        }
        
        setCameras(videoDevices);
        
        // Use local variable for camera deviceId
        const cameraToUse = videoDevices[0].deviceId;
        
        // Update state for later use
        setSelectedCamera(cameraToUse);
        console.log('🎥 Will use camera:', videoDevices[0].label, cameraToUse);
      } catch (permError: any) {
        if (permError.name === 'NotAllowedError') {
          throw new Error('Quyền truy cập camera bị từ chối');
        }
        throw permError;
      }
      
      const html5QrCode = new Html5Qrcode('qr-reader');
      qrScannerRef.current = html5QrCode;

      // Use getCameras function (already filtered external cameras)
      const videoDevices = await getCameras();
      
      if (videoDevices.length === 0) {
        throw new Error('Không tìm thấy webcam ngoài cho QR scanner!');
      }
      
      const targetCamera = videoDevices[0];
      console.log('🎥 QR Scanner starting with camera:', targetCamera.label, targetCamera.deviceId);
      
      const cameraConfig = { deviceId: { exact: targetCamera.deviceId } };
      
      console.log('🎥 Starting QR scanner with exact external camera');
      
      try {
        await html5QrCode.start(
          cameraConfig,
          { 
            fps: 10, 
            qrbox: { width: 250, height: 250 }
          },
          async (decodedText) => {
            console.log('🎯 QR Code detected:', decodedText);
            if (step === 'scan') {
              // Check if tracking code already in queue
              const isDuplicate = queue.some(session => session.tracking_code === decodedText);
              
              // Also check localStorage for recently recorded codes (within last 24 hours)
              const recentCodes = JSON.parse(localStorage.getItem('recorded_codes') || '[]');
              const isRecentlyRecorded = recentCodes.some((item: any) => {
                const hoursSince = (Date.now() - item.timestamp) / (1000 * 60 * 60);
                return item.code === decodedText && hoursSince < 24;
              });
              
              if (isDuplicate) {
                speak('Mã đã quay trong phiên này');
                alert(`⚠️ Mã ${decodedText} đã được quay trong phiên này.\nVui lòng dùng mã khác!`);
                console.log('❌ Duplicate in current session:', decodedText);
                console.log('Current queue:', queue.map(s => s.tracking_code));
                return;
              }
              
              if (isRecentlyRecorded) {
                speak('Mã đã quay gần đây');
                const confirmRecord = confirm(`⚠️ Mã ${decodedText} đã được quay trong 24 giờ qua.\n\nBạn có chắc muốn quay lại?`);
                if (!confirmRecord) {
                  console.log('❌ User cancelled duplicate recording:', decodedText);
                  return;
                }
                console.log('✅ User confirmed re-recording:', decodedText);
              }
              
              console.log('✅ New tracking code, proceeding with recording:', decodedText);
              
              // Save tracking code and stop QR scanner completely
              setCurrentTrackingCode(decodedText);
              
              // Stop QR scanner completely (this will stop the camera too)
              if (qrScannerRef.current) {
                try {
                  await qrScannerRef.current.stop();
                  qrScannerRef.current.clear();
                  qrScannerRef.current = null;
                  console.log('✅ QR Scanner stopped completely');
                } catch (e) {
                  console.error('Error stopping QR scanner:', e);
                }
              }
              
              // Wait a bit for QR scanner to fully release camera
              await new Promise(resolve => setTimeout(resolve, 300));
              
              // Start recording - will create NEW camera stream
              console.log('⏰ Starting recording (will request new camera access)...');
              startRecording(decodedText);
          }
        },
        (errorMessage) => {
          // QR scan error - mostly safe to ignore
          console.log('QR scan error (normal):', errorMessage);
        }
      );
      } catch (startError: any) {
        console.error('❌ Camera start failed:', startError);
        
        // If specific camera fails, try next camera or fallback to any camera
        if (videoDevices.length > 1) {
          console.log('⚠️ First camera failed, trying next camera...');
          const nextCamera = videoDevices[1];
          try {
            await html5QrCode.start(
              { deviceId: { exact: nextCamera.deviceId } },
              { fps: 10, qrbox: { width: 250, height: 250 } },
              async (decodedText) => {
                console.log('🎯 QR Code detected:', decodedText);
                if (step === 'scan') {
                  const isDuplicate = queue.some(session => session.tracking_code === decodedText);
                  if (isDuplicate) {
                    speak('Mã đã quay rồi');
                    alert(`⚠️ Mã ${decodedText} đã được quay trong phiên này.\nVui lòng dùng mã khác!`);
                    return;
                  }
                  setCurrentTrackingCode(decodedText);
                  if (qrScannerRef.current) {
                    try {
                      await qrScannerRef.current.stop();
                      qrScannerRef.current.clear();
                      qrScannerRef.current = null;
                    } catch (e) {
                      console.error('Error stopping QR scanner:', e);
                    }
                  }
                  await new Promise(resolve => setTimeout(resolve, 300));
                  startRecording(decodedText);
                }
              },
              (errorMessage) => {
                console.log('QR scan error (normal):', errorMessage);
              }
            );
            console.log('✅ Using camera:', nextCamera.label);
            return; // Success, exit
          } catch (retryError) {
            console.error('❌ Next camera also failed:', retryError);
          }
        }
        
        // Try facingMode as last resort
        console.log('⚠️ All specific cameras failed, trying facingMode environment...');
        setSelectedCamera('');
        
        try {
          await html5QrCode.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 250, height: 250 } },
            (decodedText) => {
              if (step === 'scan') {
                const isDuplicate = queue.some(session => session.tracking_code === decodedText);
                if (isDuplicate) {
                  speak('Mã đã quay rồi');
                  alert(`⚠️ Mã ${decodedText} đã được quay trong phiên này.\nVui lòng dùng mã khác!`);
                  return;
                }
                setCurrentTrackingCode(decodedText);
                stopQrScanner();
                setTimeout(() => {
                  startRecording(decodedText);
                }, 500);
              }
            },
            (errorMessage) => {
              console.log('QR scan error (fallback, normal):', errorMessage);
            }
          );
          console.log('✅ Using facingMode fallback');
        } catch (fallbackError) {
          console.error('❌ Fallback also failed:', fallbackError);
          throw new Error('Không thể khởi động camera. Vui lòng kiểm tra:\n- Camera đang hoạt động\n- Không bị app khác sử dụng\n- OBS Virtual Camera đã được Start trong OBS (nếu dùng)');
        }
      }
    } catch (error: any) {
      console.error('Error starting QR scanner:', error);
      
      if (error.message?.includes('Không tìm thấy element QR scanner')) {
        alert('❌ Lỗi giao diện!\n\nElement QR scanner chưa ready.\nVui lòng refresh trang và thử lại.');
      } else if (error.name === 'OverconstrainedError') {
        alert('❌ Camera không khả dụng!\n\nCamera đã chọn không hoạt động.\nVui lòng thử lại hoặc chọn camera khác.');
        setSelectedCamera(''); // Reset camera selection
      } else if (error.message?.includes('Quyền truy cập camera bị từ chối')) {
        alert('❌ Quyền truy cập camera bị từ chối!\n\nVui lòng:\n1. Click vào biểu tượng khóa/camera ở thanh địa chỉ\n2. Cho phép truy cập camera\n3. Refresh trang và thử lại');
      } else if (error.message?.includes('không hỗ trợ camera streaming')) {
        alert('❌ Trình duyệt không hỗ trợ camera streaming!\n\nVui lòng:\n- Sử dụng Chrome/Firefox/Safari\n- Đảm bảo kết nối HTTPS\n- Cho phép truy cập camera');
      } else if (error.message?.includes('Không có camera nào khả dụng')) {
        alert('❌ Không tìm thấy camera!\n\nVui lòng:\n- Kết nối camera/webcam\n- Cho phép truy cập camera\n- Refresh trang và thử lại');
      } else {
        alert('❌ Không thể khởi động camera để quét QR\n\nLỗi: ' + (error.message || error));
      }
      
      setIsScanning(false);
    }
  };

  const stopQrScanner = async () => {
    if (qrScannerRef.current) {
      try {
        // Try to get camera info before stopping
        const qrVideo = document.querySelector('#qr-reader video') as HTMLVideoElement;
        if (qrVideo && qrVideo.srcObject) {
          const stream = qrVideo.srcObject as MediaStream;
          const videoTrack = stream.getVideoTracks()[0];
          if (videoTrack) {
            const settings = videoTrack.getSettings();
            if (settings.deviceId) {
              console.log('QR Scanner used camera deviceId:', settings.deviceId);
              setSelectedCamera(settings.deviceId);
            }
          }
          
          // Explicitly stop all tracks to release camera
          stream.getTracks().forEach(track => {
            console.log('Stopping track:', track.label);
            track.stop();
          });
        }
        
        await qrScannerRef.current.stop();
        qrScannerRef.current?.clear();
        
        qrScannerRef.current = null;
        console.log('✅ QR Scanner stopped and camera released');
        setIsScanning(false);
      } catch (error) {
        console.error('Error stopping scanner:', error);
        qrScannerRef.current = null;
        setIsScanning(false);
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
    if (!canvasRef.current || !videoRef.current) {
      console.log('DrawOverlay exit - no canvas/video:', { hasCanvas: !!canvasRef.current, hasVideo: !!videoRef.current });
      return;
    }
    
    // Don't check step here - let it draw regardless
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const ctx = canvas.getContext('2d');
    
    // IMPORTANT: NEVER set canvas.width or canvas.height in animation loop!
    // Setting width/height CLEARS the canvas completely.
    // Canvas size should be set ONCE before recording starts.
    
    if (!ctx || canvas.width === 0 || canvas.height === 0) {
      console.log('No ctx or canvas size:', { hasCtx: !!ctx, width: canvas.width, height: canvas.height });
      animationFrameRef.current = requestAnimationFrame(drawOverlay);
      return;
    }

    // Draw video frame first - scale video to fill canvas (4K or best available)
    try {
      // Check if video has data to draw
      if (video.readyState < 2) {
        console.log('⚠️ Video not ready yet, readyState:', video.readyState);
        animationFrameRef.current = requestAnimationFrame(drawOverlay);
        return;
      }
      
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        console.log('⚠️ Video dimensions not available:', video.videoWidth, 'x', video.videoHeight);
        animationFrameRef.current = requestAnimationFrame(drawOverlay);
        return;
      }
      
      // Always use full canvas dimensions (4K, 2K, or fallback resolution)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      // Log every 30 frames (once per second at 30fps) to verify drawing
      drawFrameCountRef.current++;
      if (drawFrameCountRef.current % 30 === 0) {
        console.log('🎨 Drew frame', drawFrameCountRef.current, 'from video', video.videoWidth, 'x', video.videoHeight, 'to canvas', canvas.width, 'x', canvas.height);
      }
    } catch (e) {
      console.error('Failed to draw video:', e);
      animationFrameRef.current = requestAnimationFrame(drawOverlay);
      return;
    }

    // Scale text based on video resolution for proper overlay sizing
    const scale = Math.min(canvas.width / 1920, canvas.height / 1080);
    const fontSize = Math.max(24, 28 * scale);
    const smallFontSize = Math.max(20, 24 * scale);
    
    // Draw overlays scaled to video resolution
    ctx.font = `bold ${fontSize}px Arial`;
    ctx.textBaseline = 'top';

    // REC indicator (top-left) - scaled to video resolution
    const recWidth = 180 * scale;
    const recHeight = 50 * scale;
    const margin = 15 * scale;
    
    ctx.fillStyle = 'rgba(220, 38, 38, 0.95)';
    ctx.fillRect(margin, margin, recWidth, recHeight);
    ctx.fillStyle = 'white';
    ctx.fillText(`● REC ${formatTime(recordingTime)}`, margin + 10 * scale, margin + 10 * scale);

    // Date/Time (top-right) - scaled to video resolution
    let displayDateTime;
    if (recordingStartTime) {
      displayDateTime = new Date(recordingStartTime.getTime() + recordingTime * 1000);
    } else {
      displayDateTime = new Date();
    }
    const dateTimeText = formatDateTime(displayDateTime);
    const dateTimeWidth = ctx.measureText(dateTimeText).width;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(canvas.width - dateTimeWidth - 40 * scale, margin, dateTimeWidth + 30 * scale, recHeight);
    ctx.fillStyle = 'white';
    ctx.fillText(dateTimeText, canvas.width - dateTimeWidth - 25 * scale, margin + 10 * scale);

    // Tracking code (bottom-left) - scaled to video resolution
    const codeWidth = 350 * scale;
    const codeHeight = 50 * scale;
    const bottomMargin = 65 * scale;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(margin, canvas.height - bottomMargin, codeWidth, codeHeight);
    ctx.fillStyle = 'white';
    ctx.font = `bold ${smallFontSize}px monospace`;
    ctx.fillText(currentTrackingCode, margin + 10 * scale, canvas.height - bottomMargin + 15 * scale);

    // Continue animation
    animationFrameRef.current = requestAnimationFrame(drawOverlay);
  };

  const startRecording = async (trackingCode: string) => {
    try {
      console.log('Setting step to recording...');
      setStep('recording');
      setRecordingTime(0);
      setRecordingStartTime(new Date()); // Set start time
      
      // Speak after a short delay to ensure it works
      setTimeout(() => speak('Bắt đầu quay'), 200);

      console.log('Starting recording with QR camera stream...');
      
      console.log('📹 Creating NEW camera stream for recording...');
      
      // ALWAYS create new stream for recording (don't reuse QR scanner stream)
      let stream: MediaStream;
      
      try {
        // Enumerate and select external camera
        await navigator.mediaDevices.getUserMedia({ video: true });
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(device => device.kind === 'videoinput');
        
        console.log('🎥 Available cameras:', videoDevices.map(d => d.label));
        
        const externalCameras = videoDevices.filter(device => {
          const label = device.label.toLowerCase();
          const isBuiltIn = label.includes('integrated') || 
                          label.includes('facetime') ||
                          label.includes('built-in');
          return !isBuiltIn;
        });
        
        if (externalCameras.length === 0) {
          throw new Error('Không tìm thấy webcam ngoài!');
        }
        
        const targetCamera = externalCameras[0];
        console.log('📹 Recording using camera:', targetCamera.label);
        
        // Let camera use its MAXIMUM native resolution - no constraints
        let videoConstraints: any = {
          deviceId: { exact: targetCamera.deviceId }
          // NO width/height constraints - let camera choose its best resolution
        };
        
        try {
          console.log('📸 Getting camera at maximum native resolution...');
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false
          });
          const videoTrack = stream.getVideoTracks()[0];
          const settings = videoTrack.getSettings();
          console.log('✅ Got camera stream:', settings.width, 'x', settings.height, '@', settings.frameRate, 'fps');
          console.log('📹 Camera capabilities:', videoTrack.getCapabilities());
        } catch (error) {
          console.error('❌ Failed to get camera stream:', error);
          throw error;
        }
        
      } catch (error) {
        console.error('❌ Failed to start camera:', error);
        alert(`Không thể khởi động camera!\nLỗi: ${error}\nVui lòng refresh trang.`);
        setStep('scan');
        return;
      }

      streamRef.current = stream;

      // Wait for video and canvas refs to be available
      let retries = 0;
      const maxRetries = 20; // 2 seconds max
      
      while ((!videoRef.current || !canvasRef.current) && retries < maxRetries) {
        console.log(`⏳ Waiting for video/canvas refs... attempt ${retries + 1}/${maxRetries}`);
        await new Promise(resolve => setTimeout(resolve, 100));
        retries++;
      }

      if (!videoRef.current || !canvasRef.current) {
        console.error('❌ Video or canvas ref still not available after waiting');
        // Cleanup stream
        stream.getTracks().forEach(track => track.stop());
        alert('Lỗi: Video element chưa sẵn sàng! Vui lòng thử lại.');
        setStep('scan');
        return;
      }
      
      console.log('✅ Video and canvas refs are ready');

      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      console.log('📹 Setting video srcObject...');
      console.log('📹 Stream ID:', stream.id);
      console.log('📹 Stream active:', stream.active);
      console.log('📹 Stream tracks:', stream.getTracks().map(t => ({
        kind: t.kind,
        id: t.id,
        label: t.label,
        enabled: t.enabled,
        readyState: t.readyState,
        muted: t.muted
      })));
      
      // Check if video element is ready
      console.log('📹 Video element ready:', !!video);
      console.log('📹 Video current src:', video.src);
      console.log('📹 Video current srcObject:', video.srcObject);
      
      video.srcObject = stream;
      video.muted = true;
      video.autoplay = true;
      video.playsInline = true;
      
      console.log('✅ Video srcObject set:', video.srcObject === stream);
      
      // CRITICAL: Wait for video to have actual frame data before proceeding
      console.log('🎬 Waiting for video to load data...');
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          console.warn('⚠️ Video loadeddata timeout, proceeding anyway...');
          resolve();
        }, 5000);

        video.addEventListener('loadeddata', () => {
          console.log('✅ Video loadeddata event fired');
          clearTimeout(timeout);
          resolve();
        }, { once: true });

        // Start playback
        video.play().catch(err => {
          console.warn('Video play warning:', err);
          clearTimeout(timeout);
          resolve();
        });
      });
      
      console.log('📹 Video state after loadeddata:', {
        readyState: video.readyState,
        paused: video.paused,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight
      });
      
      // Continue regardless of metadata - canvas stream works independently
      console.log('⏩ Proceeding to canvas setup (metadata not required for canvas stream)');
      
      // Use actual video stream dimensions - don't scale up
      let targetWidth = video.videoWidth || 1920;
      let targetHeight = video.videoHeight || 1080;
      
      console.log('📐 Using video stream dimensions:', targetWidth, 'x', targetHeight);
      console.log('📐 Video element display size:', video.clientWidth, 'x', video.clientHeight);

      if (!canvasRef.current || !videoRef.current) throw new Error('Canvas or Video not available');

      // CRITICAL: Force canvas to 4K resolution BEFORE anything else - SET ONLY ONCE!
      if (canvasRef.current) {
        const canvas = canvasRef.current;
        
        // Use calculated targetWidth/targetHeight (4K or best available)
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        console.log('🎯 INIT: Set Canvas to resolution (ONCE):', canvas.width, 'x', canvas.height);
        
        // Force a redraw to ensure canvas is ready
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Test draw - fill with red to verify canvas works
          ctx.fillStyle = 'red';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
          console.log('🎯 Canvas test filled with red at', targetWidth, 'x', targetHeight);
          
          // Then clear it
          setTimeout(() => {
            ctx.fillStyle = 'black';
            ctx.fillRect(0, 0, targetWidth, targetHeight);
            console.log('🎯 Canvas cleared to black');
          }, 100);
        }
      }

      // Wait for video frames to be available
      console.log('⏳ Waiting for video frames to stabilize...');
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      console.log('✅ Video should have stable frames now');
      console.log('📹 Final video dimensions:', video.videoWidth, 'x', video.videoHeight);
      console.log('📹 Final video readyState:', video.readyState);
      console.log('📹 Final video paused:', video.paused);
      console.log('📹 Final video currentTime:', video.currentTime);

      // Start drawing loop BEFORE starting MediaRecorder
      console.log('🎨 Starting drawOverlay loop...');
      drawOverlay();

      // Get canvas stream at maximum resolution (4K if available)
      console.log('🎯 Canvas before captureStream:', canvasRef.current.width, 'x', canvasRef.current.height);
      console.log('🎯 Canvas clientSize:', canvasRef.current.clientWidth, 'x', canvasRef.current.clientHeight);
      
      // Wait a bit for drawOverlay to render at least one frame
      await new Promise(resolve => setTimeout(resolve, 500));
      console.log('🎨 DrawOverlay should have rendered frames now');
      
      const canvasStream = canvasRef.current.captureStream(60); // 60fps for 4K
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0) {
        canvasStream.addTrack(audioTracks[0]);
      }

      // Log stream track settings immediately after creation
      const canvasVideoTrack = canvasStream.getVideoTracks()[0];
      if (canvasVideoTrack) {
        const settings = canvasVideoTrack.getSettings();
        console.log('📹 IMMEDIATE Canvas video track settings:', settings);
        console.log('📹 IMMEDIATE Track width x height:', settings.width, 'x', settings.height);
        
        // Try to apply constraints to force highest resolution
        try {
          await canvasVideoTrack.applyConstraints({
            width: { exact: 3840 },
            height: { exact: 2160 }
          });
          console.log('✅ Applied 4K constraints to video track');
          const newSettings = canvasVideoTrack.getSettings();
          console.log('📹 AFTER constraints:', newSettings.width, 'x', newSettings.height);
        } catch (constraintError) {
          console.warn('⚠️ Could not apply 4K constraints, trying 2K...', constraintError);
          try {
            await canvasVideoTrack.applyConstraints({
              width: { exact: 2560 },
              height: { exact: 1440 }
            });
            console.log('✅ Applied 2K constraints to video track');
          } catch (constraint2K) {
            console.warn('⚠️ Could not apply 2K constraints:', constraint2K);
          }
        }
      }

      // Try different codecs - use high bitrate for quality
      let mimeType = 'video/webm;codecs=vp9';
      let bitrate = 20000000; // 20 Mbps for high quality
      
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
        mimeType = 'video/webm;codecs=vp9';
        bitrate = 20000000; // VP9 with 20 Mbps
        console.log('✅ Using VP9 codec with 20 Mbps (high quality)');
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=h264')) {
        mimeType = 'video/webm;codecs=h264';
        bitrate = 20000000; // H264 with 20 Mbps
        console.log('✅ Using H264 codec with 20 Mbps');
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8')) {
        mimeType = 'video/webm;codecs=vp8';
        bitrate = 25000000; // VP8 needs higher bitrate
        console.log('⚠️ Using VP8 codec with 25 Mbps');
      } else {
        mimeType = 'video/webm';
        bitrate = 25000000;
        console.log('⚠️ Using default codec with 25 Mbps');
      }

      console.log('Using mimeType:', mimeType);
      console.log('🎯 Canvas dimensions BEFORE MediaRecorder:', canvasRef.current.width, 'x', canvasRef.current.height);
      console.log('Canvas stream video track settings:');
      const streamVideoTrack = canvasStream.getVideoTracks()[0];
      if (streamVideoTrack) {
        const settings = streamVideoTrack.getSettings();
        console.log('📹 Canvas video track settings:', settings);
        console.log('📹 Track width x height:', settings.width, 'x', settings.height);
      }

      const mediaRecorder = new MediaRecorder(canvasStream, {
        mimeType,
        videoBitsPerSecond: bitrate
      });

      console.log('🔴 MediaRecorder created with:', {
        mimeType,
        videoBitsPerSecond: `${(bitrate/1000000).toFixed(1)} Mbps`,
        canvasSize: canvasRef.current.width + 'x' + canvasRef.current.height,
        canvasClientSize: canvasRef.current.clientWidth + 'x' + canvasRef.current.clientHeight
      });
      
      // VERIFY canvas has correct size before recording
      if (canvasRef.current.width === 0 || canvasRef.current.height === 0) {
        console.error('❌ CRITICAL: Canvas has zero size!', canvasRef.current.width, 'x', canvasRef.current.height);
        alert('Lỗi: Canvas chưa được khởi tạo đúng cách!');
        stream.getTracks().forEach(track => track.stop());
        setStep('scan');
        return;
      }
      
      console.log('✅ Canvas size verified:', canvasRef.current.width, 'x', canvasRef.current.height);

      chunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          console.log('Data chunk received:', event.data.size, 'bytes', 'Type:', event.data.type);
          chunksRef.current.push(event.data);
        } else {
          console.warn('Empty data chunk received');
        }
      };

      mediaRecorder.onstop = () => {
        console.log('MediaRecorder stopped, chunks:', chunksRef.current.length);
        
        // Create blob from chunks immediately, before any cleanup
        const recordedChunks = [...chunksRef.current]; // Copy chunks
        
        // Use proper MIME type that matches what was recorded
        let blobMimeType = mimeType;
        if (recordedChunks.length > 0 && recordedChunks[0].type) {
          blobMimeType = recordedChunks[0].type;
          console.log('Using chunk MIME type:', blobMimeType);
        }
        
        const blob = new Blob(recordedChunks, { 
          type: blobMimeType
        });
        
        console.log('Video recorded:', blob.size, 'bytes, type:', blob.type);
        console.log('Blob details:', {
          size: blob.size,
          type: blob.type,
          chunks: recordedChunks.length
        });
        
        // Clear chunks after creating blob
        chunksRef.current = [];
        
        // Always cleanup timers first
        if (timerRef.current) {
          clearInterval(timerRef.current);
        }
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
        
        // Check blob size
        if (blob.size < 10000) {
          console.error('⚠️ Video blob very small! Recording may have failed.');
          console.error('Blob size:', blob.size, 'bytes');
          alert('⚠️ Lỗi: Video quá nhỏ (' + blob.size + ' bytes), có thể không ghi được. Vui lòng thử lại!');
          
          // Back to scan without saving
          setStep('scan');
          setCurrentTrackingCode('');
          
          // Restart QR scanner
          setTimeout(() => {
            console.log('🔄 Restarting QR scanner after failed recording...');
            startQrScanner().catch(error => {
              console.error('Failed to restart QR scanner:', error);
            });
          }, 500);
          return;
        }
        
        const session: RecordingSession = {
          tracking_code: trackingCode,
          videoBlob: blob,
          duration: recordingTime,
          timestamp: Date.now()
        };
        
        // Save directly to queue
        setQueue(prev => [...prev, session]);
        console.log('✅ Video saved to queue, size:', blob.size, 'bytes');
        
        // Save to localStorage for duplicate detection (24 hour history)
        try {
          const recentCodes = JSON.parse(localStorage.getItem('recorded_codes') || '[]');
          recentCodes.push({ code: trackingCode, timestamp: Date.now() });
          // Keep only last 100 codes
          if (recentCodes.length > 100) recentCodes.shift();
          localStorage.setItem('recorded_codes', JSON.stringify(recentCodes));
          console.log('✅ Saved to recording history:', trackingCode);
        } catch (e) {
          console.warn('Failed to save to localStorage:', e);
        }
        
        // Back to scan and restart QR scanner
        setStep('scan');
        setCurrentTrackingCode('');
        
        // Restart QR scanner to continue scanning for next video
        setTimeout(() => {
          console.log('🔄 Restarting QR scanner for next video...');
          startQrScanner().catch(error => {
            console.error('Failed to restart QR scanner:', error);
          });
        }, 500);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(100); // Request data every 100ms for smoother recording

      drawOverlay();

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
        setCurrentDateTime(new Date());
      }, 1000);

    } catch (error) {
      console.error('Error starting recording:', error);
      alert('Không thể khởi động camera để quay video');
      setStep('scan');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      console.log('Stopping recording...');
      // Request final data before stopping
      if (mediaRecorderRef.current.state === 'paused') {
        mediaRecorderRef.current.resume();
        setTimeout(() => {
          if (mediaRecorderRef.current) {
            mediaRecorderRef.current.requestData();
            mediaRecorderRef.current.stop();
          }
        }, 100);
      } else {
        mediaRecorderRef.current.requestData();
        setTimeout(() => {
          if (mediaRecorderRef.current) {
            mediaRecorderRef.current.stop();
          }
        }, 300);
      }
      speak('Kết thúc quay');
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
      speak('Tạm dừng');
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
      speak('Tiếp tục');
      
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
        // Don't update currentDateTime here
      }, 1000);
      
      drawOverlay();
    }
  };

  const completeCurrentVideo = () => {
    speak('Hoàn thành video');
    stopRecording();
  };

  const cancelSession = () => {
    const confirmCancel = confirm('Hủy toàn bộ phiên quay? Tất cả video sẽ bị xóa.');
    if (!confirmCancel) return;
    
    speak('Hủy phiên');
    
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    
    chunksRef.current = [];
    setQueue([]);
    setTempVideo(null);
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    
    setStep('scan');
    setCurrentTrackingCode('');
    setIsPaused(false);
    
    console.log('Session cancelled, all videos cleared');
  };

  const saveAndContinue = () => {
    if (tempVideo) {
      setQueue(prev => [...prev, tempVideo]);
      setTempVideo(null);
      setStep('scan');
      speak('Lưu và quay tiếp');
    }
  };

  const saveAndFinish = () => {
    if (tempVideo) {
      setQueue(prev => [...prev, tempVideo]);
      setTempVideo(null);
      setStep('scan');
      speak('Đã lưu video');
      // User will see queue and "Hoàn Thành Phiên" button
    }
  };

  const discardVideo = () => {
    if (tempVideo) {
      // Revoke blob URL to free memory
      const url = URL.createObjectURL(tempVideo.videoBlob);
      URL.revokeObjectURL(url);
      
      setTempVideo(null);
      setStep('scan');
      speak('Đã hủy video');
      console.log('Video discarded');
    }
  };

  const handleDeleteVideo = (index: number) => {
    const session = queue[index];
    const confirmDelete = confirm(`Xóa video của mã ${session.tracking_code}?`);
    
    if (confirmDelete) {
      setQueue(prev => prev.filter((_, i) => i !== index));
      speak('Đã xóa');
      console.log('Deleted video:', session.tracking_code);
    }
  };

  const handleRerecord = async (index: number) => {
    const session = queue[index];
    const confirmRerecord = confirm(`Quay lại video cho mã ${session.tracking_code}?`);
    
    if (confirmRerecord) {
      // Remove old video from queue
      setQueue(prev => prev.filter((_, i) => i !== index));
      
      // Stop QR scanner if running
      if (qrScannerRef.current) {
        await qrScannerRef.current.stop();
        qrScannerRef.current = null;
      }
      
      // Start recording with the same tracking code
      speak('Bắt đầu quay lại');
      console.log('Re-recording for:', session.tracking_code);
      
      setTimeout(() => {
        startRecording(session.tracking_code);
      }, 500);
    }
  };

  const handleComplete = async () => {
    if (queue.length === 0) {
      alert('Chưa có video nào để lưu');
      return;
    }

    setIsUploading(true);
    
    // Tạo session ID duy nhất cho phiên này
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    console.log('Starting upload for session:', sessionId);

    try {
      for (let i = 0; i < queue.length; i++) {
        const session = queue[i];
        console.log(`Uploading video ${i+1}/${queue.length}:`, session.tracking_code, session.videoBlob.size, 'bytes');
        
        // Check blob size before processing
        const maxSize = 500 * 1024 * 1024; // 500MB limit for 5-30 min videos
        if (session.videoBlob.size > maxSize) {
          console.error('Video too large:', session.videoBlob.size, 'bytes');
          throw new Error(`Video ${session.tracking_code} quá lớn (${Math.round(session.videoBlob.size/1024/1024)}MB). Giới hạn 500MB.`);
        }
        
        const reader = new FileReader();
        const base64data = await new Promise<string>((resolve, reject) => {
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('Failed to read video file'));
          reader.readAsDataURL(session.videoBlob);
        });

        const fileName = `${session.tracking_code}_${formatDate(Date.now())}_${i + 1}.webm`;

        console.log('Sending upload request for:', fileName, 'Size:', session.videoBlob.size);
        
        const response = await fetch('/api/videos/upload', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tracking_code: session.tracking_code,
            video_data: base64data,
            file_name: fileName,
            file_size: session.videoBlob.size,
            duration: session.duration,
            session_id: sessionId, // Gửi session ID để group videos
            is_first_in_session: i === 0 // Đánh dấu video đầu tiên
          })
        });

        console.log('Upload response status:', response.status, response.statusText);
        
        if (!response.ok) {
          const errorText = await response.text();
          console.error('Upload failed response:', errorText);
          throw new Error(`Upload failed for ${session.tracking_code}: ${response.status} ${response.statusText}\n${errorText}`);
        }

        const result = await response.json();
        console.log('Upload success for', session.tracking_code, ':', result);
      }

      speak('Hoàn thành');
      alert(`✓ Đã lưu thành công ${queue.length} video!`);
      setQueue([]);
      
      // Release camera when session complete
      if (qrCameraStreamRef.current) {
        qrCameraStreamRef.current.getTracks().forEach(track => {
          console.log('Stopping camera track:', track.label);
          track.stop();
        });
        qrCameraStreamRef.current = null;
        console.log('✅ Camera released after session complete');
      }
      
      router.push('/');
    } catch (error) {
      console.error('Error uploading videos:', error);
      alert('Có lỗi xảy ra khi lưu video');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadAll = () => {
    if (queue.length === 0) {
      alert('Chưa có video nào để tải');
      return;
    }

    speak('Bắt đầu tải');

    queue.forEach((session, index) => {
      const url = URL.createObjectURL(session.videoBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${session.tracking_code}_${formatDate(Date.now())}_${index + 1}.webm`;
      
      // Delay each download slightly to avoid browser blocking
      setTimeout(() => {
        link.click();
        URL.revokeObjectURL(url);
        
        if (index === queue.length - 1) {
          speak('Hoàn thành');
          alert(`✓ Đã tải ${queue.length} video về máy!`);
        }
      }, index * 500);
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto py-8 px-4">
        <div className="mb-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => router.push('/')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Trang Chủ
          </Button>
          {queue.length > 0 && step === 'scan' && (
            <div className="flex gap-2">
              <Button 
                onClick={handleDownloadAll}
                disabled={isUploading}
                className="bg-blue-600 hover:bg-blue-700"
                size="lg"
              >
                <VideoIcon className="h-5 w-5 mr-2" />
                Tải Về Máy ({queue.length})
              </Button>
              <Button 
                onClick={handleComplete}
                disabled={isUploading}
                className="bg-green-600 hover:bg-green-700"
                size="lg"
              >
                {isUploading ? 'Đang lưu...' : `Hoàn Thành Phiên (${queue.length})`}
              </Button>
            </div>
          )}
        </div>

        <Card className="max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-6 w-6 text-red-600" />
              {step === 'scan' && 'Quét Mã Đơn Hàng'}
              {step === 'recording' && `Đang Quay: ${currentTrackingCode}`}
              {step === 'preview' && 'Xem Lại Video'}
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-4">
            {step === 'scan' && (
              <>
                {cameras.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Chọn Camera: ({cameras.length} camera)</label>
                    <select
                      value={selectedCamera}
                      onChange={(e) => {
                        setSelectedCamera(e.target.value);
                        // Restart scanner with new camera if already scanning
                        if (isScanning) {
                          stopQrScanner();
                          setTimeout(() => startQrScanner(), 500);
                        }
                      }}
                      disabled={isScanning}
                      className="w-full px-3 py-2 border rounded-lg bg-white disabled:bg-gray-100"
                    >
                      {cameras.map((camera) => (
                        <option key={camera.deviceId} value={camera.deviceId}>
                          {camera.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div id="qr-reader" className="w-full rounded-lg border-2 border-dashed" style={{ aspectRatio: '16/9' }}></div>
                
                {!isScanning && (
                  <Button onClick={startQrScanner} className="w-full bg-red-600 hover:bg-red-700" size="lg">
                    <QrCode className="h-5 w-5 mr-2" />
                    Bắt Đầu Quét
                  </Button>
                )}

                <p className="text-sm text-slate-500 text-center">
                  Quét mã → Tự động bắt đầu quay → Quét lại để dừng
                </p>
              </>
            )}

            {step === 'recording' && (
              <>
                <div className="relative w-full rounded-lg overflow-hidden bg-black" style={{ aspectRatio: '16/9' }}>
                  {/* Canvas overlay on top showing the recording with text */}
                  <canvas 
                    ref={canvasRef} 
                    className="absolute inset-0 w-full h-full z-10"
                    style={{ objectFit: 'contain', display: 'block', maxWidth: '100%', maxHeight: '100%' }}
                  />
                  {/* Video element underneath - MUST be visible for canvas.drawImage() to work */}
                  <video 
                    ref={videoRef} 
                    autoPlay 
                    muted 
                    playsInline 
                    className="absolute inset-0 w-full h-full z-0"
                    style={{ objectFit: 'contain', display: 'block', opacity: 1 }}
                  />
                </div>

                <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-center">
                  <p className="text-lg font-bold text-red-900">
                    ● ĐANG QUAY - {formatTime(recordingTime)}
                  </p>
                  <p className="text-sm text-red-700 mt-1">
                    Mã: <span className="font-mono font-bold">{currentTrackingCode}</span>
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button 
                    onClick={cancelSession} 
                    variant="outline"
                    className="border-red-400 text-red-700 hover:bg-red-50" 
                    size="lg"
                  >
                    Huỷ Phiên
                  </Button>
                  
                  {!isPaused ? (
                    <Button 
                      onClick={pauseRecording} 
                      className="flex-1 bg-yellow-600 hover:bg-yellow-700" 
                      size="lg"
                    >
                      Tạm Dừng
                    </Button>
                  ) : (
                    <Button 
                      onClick={resumeRecording} 
                      className="flex-1 bg-yellow-600 hover:bg-yellow-700" 
                      size="lg"
                    >
                      Tiếp Tục
                    </Button>
                  )}
                  
                  <Button 
                    onClick={completeCurrentVideo} 
                    className="flex-1 bg-green-600 hover:bg-green-700" 
                    size="lg"
                  >
                    <CheckCircle className="h-5 w-5 mr-2" />
                    Hoàn Thành
                  </Button>
                </div>
              </>
            )}

            {/* Queue Display */}
            {queue.length > 0 && (
              <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                <h3 className="font-semibold text-green-900 mb-3 flex items-center gap-2">
                  <CheckCircle className="h-5 w-5" />
                  Đã quay: {queue.length} video
                </h3>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {queue.map((session, index) => (
                    <div key={index} className="flex items-center justify-between p-2 bg-white rounded text-sm border border-gray-200">
                      <span className="font-mono font-semibold">{session.tracking_code}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          <VideoIcon className="h-3 w-3 mr-1" />
                          {formatTime(session.duration)}
                        </Badge>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => handleRerecord(index)}
                          className="h-7 px-2 text-xs"
                        >
                          ↻ Quay Lại
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => handleDeleteVideo(index)}
                          className="h-7 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          ✕ Xóa
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
