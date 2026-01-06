import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import db from '@/lib/db';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const resolvedParams = await params;
  const videoId = parseInt(resolvedParams.id);
  
  try {
    console.log('Download request for video ID:', videoId);
    
    // Get video info from database
    const stmt = db.prepare('SELECT * FROM videos WHERE id = ?');
    const video = stmt.get(videoId) as any;
    
    if (!video) {
      console.error('Video not found:', videoId);
      return NextResponse.json(
        { error: 'Video not found' },
        { status: 404 }
      );
    }

    console.log('Video found:', video.file_name, 'Path:', video.video_path);

    // Read video file
    const filePath = path.join(process.cwd(), 'public', video.video_path);
    console.log('Reading file from:', filePath);
    
    const fileBuffer = await readFile(filePath);
    console.log('File read successfully, size:', fileBuffer.length);

    // Return video file with proper headers for WebM
    const response = new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': 'video/webm; codecs=vp8',
        'Content-Disposition': `attachment; filename="${video.file_name}"`,
        'Content-Length': fileBuffer.length.toString(),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      },
    });
    
    console.log('Sending video response with headers:', {
      'Content-Type': 'video/webm; codecs=vp8',
      'Content-Length': fileBuffer.length,
      filename: video.file_name
    });
    
    return response;
  } catch (error: any) {
    console.error('Error downloading video:', error);
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      stack: error.stack
    });
    return NextResponse.json(
      { error: 'Failed to download video', details: error.message },
      { status: 500 }
    );
  }
}
