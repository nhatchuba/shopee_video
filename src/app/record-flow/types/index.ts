export interface RecordingSession {
  tracking_code: string;
  videoBlob: Blob;
  duration: number;
  timestamp: number;
}

export type Step = 'scan' | 'recording' | 'preview';

export interface CameraDevice {
  deviceId: string;
  label: string;
}

export interface RecordedCode {
  code: string;
  timestamp: number;
}
