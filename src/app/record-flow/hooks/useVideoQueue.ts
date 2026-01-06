import { useState, useRef } from 'react';
import { RecordingSession } from '../types';

export const useVideoQueue = () => {
  const [queue, setQueue] = useState<RecordingSession[]>([]);

  const addToQueue = (session: RecordingSession) => {
    setQueue(prev => [...prev, session]);
  };

  const removeFromQueue = (index: number) => {
    setQueue(prev => prev.filter((_, i) => i !== index));
  };

  const clearQueue = () => {
    setQueue([]);
  };

  const isDuplicate = (trackingCode: string): boolean => {
    return queue.some(session => session.tracking_code === trackingCode);
  };

  return {
    queue,
    addToQueue,
    removeFromQueue,
    clearQueue,
    isDuplicate
  };
};
