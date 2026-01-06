import { RecordedCode } from '../types';

const STORAGE_KEY = 'recorded_codes';
const MAX_HISTORY = 100;

export const saveToHistory = (trackingCode: string): void => {
  try {
    const history = getHistory();
    history.push({ code: trackingCode, timestamp: Date.now() });
    
    // Keep only last 100 codes
    if (history.length > MAX_HISTORY) {
      history.shift();
    }
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    console.log('✅ Saved to recording history:', trackingCode);
  } catch (e) {
    console.warn('Failed to save to localStorage:', e);
  }
};

export const getHistory = (): RecordedCode[] => {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.warn('Failed to read from localStorage:', e);
    return [];
  }
};

export const isRecentlyRecorded = (trackingCode: string, hoursLimit: number = 24): boolean => {
  const history = getHistory();
  return history.some(item => {
    const hoursSince = (Date.now() - item.timestamp) / (1000 * 60 * 60);
    return item.code === trackingCode && hoursSince < hoursLimit;
  });
};

export const clearHistory = (): void => {
  localStorage.removeItem(STORAGE_KEY);
};
