import { NextResponse } from 'next/server';
import { writeFile, mkdir, stat } from 'fs/promises';
import path from 'path';
import { getOrderByTrackingCode, createOrder, createVideo } from '@/lib/queries';

// Note: Body size limit in Next.js App Router is controlled by next.config.ts
// Default is 4MB. For larger videos, handle streaming or chunked uploads.

export async function POST(request: Request) {
  try {
    console.log('Video upload API called');
    
    const { tracking_code, video_data, file_name, file_size, duration, session_id, is_first_in_session } = await request.json();

    console.log('Upload request:', {
      tracking_code,
      file_name,
      file_size,
      duration,
      session_id,
      is_first_in_session,
      video_data_length: video_data ? video_data.length : 0
    });

    if (!tracking_code || !video_data || !file_name) {
      console.error('Missing required fields:', { tracking_code, has_video_data: !!video_data, file_name });
      return NextResponse.json(
        { error: 'Missing required fields: tracking_code, video_data, or file_name' },
        { status: 400 }
      );
    }

    // Check video data size before processing
    if (video_data.length > 700 * 1024 * 1024) { // 700MB base64 limit (for ~500MB videos)
      console.error('Video data too large:', video_data.length);
      return NextResponse.json(
        { error: 'Video data too large. Maximum 500MB video file.' },
        { status: 413 }
      );
    }

    // Create videos directory if it doesn't exist
    const videosDir = path.join(process.cwd(), 'public', 'videos');
    try {
      await mkdir(videosDir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }

    // Convert base64 to buffer and save file
    console.log('Converting base64 data to buffer...');
    console.log('Original video_data length:', video_data.length);
    console.log('First 100 chars of video_data:', video_data.substring(0, 100));
    
    // Remove data URL prefix (support various formats including codecs parameter)
    const base64Data = video_data.replace(/^data:video\/[^;]+;(?:codecs=[^;]+;)?base64,/, '');
    console.log('After removing header, base64Data length:', base64Data.length);
    console.log('First 100 chars of base64Data:', base64Data.substring(0, 100));
    
    const buffer = Buffer.from(base64Data, 'base64');
    const filePath = path.join(videosDir, file_name);
    
    console.log('Saving video:', file_name, 'Buffer size:', buffer.length, 'bytes');
    console.log('Original file_size from request:', file_size, 'bytes');
    console.log('File path:', filePath);
    
    await writeFile(filePath, buffer);
    
    // Verify file was written correctly
    try {
      const fileStats = await stat(filePath);
      const savedSize = fileStats.size;
      console.log('Video saved successfully. File size on disk:', savedSize, 'bytes');
      
      if (savedSize !== buffer.length) {
        console.warn('⚠️ File size mismatch! Expected:', buffer.length, 'Actual:', savedSize);
      }
      
      if (savedSize < 10000) {
        throw new Error('Video file too small - may be corrupted');
      }
    } catch (statError) {
      console.error('Error verifying saved file:', statError);
      throw new Error('Failed to verify saved video file');
    }

    // Get the most recent order within 3 hours (regardless of tracking code)
    // to group all videos in the same recording session
    let orderId: number;
    
    // Query to get the most recent order created within 3 hours
    const db = require('@/lib/db').default;
    
    // If session_id is provided, use it to group videos
    if (session_id) {
      // Check if order exists for this session_id
      const existingOrder = db.prepare(`
        SELECT * FROM orders 
        WHERE order_info LIKE ?
        ORDER BY created_at DESC 
        LIMIT 1
      `).get(`%${session_id}%`);
      
      if (existingOrder && !is_first_in_session) {
        // Use existing order for this session
        orderId = existingOrder.id;
        console.log('Using existing session order:', orderId, 'for session:', session_id);
      } else {
        // Create new order for this session
        orderId = createOrder({
          tracking_code,
          order_info: `Phiên quay ${new Date().toLocaleString('vi-VN')} - ${session_id}`
        }) as number;
        console.log('Created new session order:', orderId, 'for session:', session_id);
      }
    } else {
      // Legacy: fallback to 3-hour grouping if no session_id
      const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
      
      const recentOrder = db.prepare(`
        SELECT * FROM orders 
        WHERE datetime(created_at) > datetime(?)
        ORDER BY created_at DESC 
        LIMIT 1
      `).get(threeHoursAgo);

      if (recentOrder) {
        orderId = recentOrder.id;
        console.log('Using existing recent order:', orderId);
      } else {
        orderId = createOrder({
          tracking_code,
          order_info: 'Phiên quay - ' + new Date().toLocaleString('vi-VN')
        }) as number;
        console.log('Created new order:', orderId);
      }
    }

    // Create video record
    const videoId = createVideo({
      order_id: orderId,
      video_path: `/videos/${file_name}`,
      file_name,
      file_size,
      duration
    });

    return NextResponse.json({
      success: true,
      message: 'New order created with video',
      order_id: orderId,
      video_id: videoId,
      video_path: `/videos/${file_name}`
    });

  } catch (error: any) {
    console.error('Error uploading video:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to upload video' },
      { status: 500 }
    );
  }
}
