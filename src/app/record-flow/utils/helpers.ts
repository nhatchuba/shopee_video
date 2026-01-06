import { CameraDevice } from '../types';

export const getCameras = async (): Promise<CameraDevice[]> => {
  try {
    await navigator.mediaDevices.getUserMedia({ video: true });
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter(device => device.kind === 'videoinput');
    
    // Filter out integrated/built-in cameras
    const externalCameras = videoDevices.filter(device => {
      const label = device.label.toLowerCase();
      return !label.includes('integrated') && 
             !label.includes('facetime') && 
             !label.includes('built-in');
    });
    
    return externalCameras.map(device => ({
      deviceId: device.deviceId,
      label: device.label
    }));
  } catch (error) {
    console.error('Error getting cameras:', error);
    return [];
  }
};

export const speak = (text: string) => {
  if ('speechSynthesis' in window) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'vi-VN';
    utterance.rate = 1.2;
    window.speechSynthesis.speak(utterance);
  }
};
