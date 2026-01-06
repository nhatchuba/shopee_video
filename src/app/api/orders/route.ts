import { NextResponse } from 'next/server';
import { getOrders, createOrder, searchOrders } from '@/lib/queries';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search');

    if (search) {
      const orders = searchOrders(search);
      return NextResponse.json(orders);
    }

    const orders = getOrders();
    return NextResponse.json(orders);
  } catch (error) {
    console.error('Error fetching orders:', error);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const data = await request.json();
    const orderId = createOrder(data);
    return NextResponse.json({ id: orderId, message: 'Order created successfully' }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating order:', error);
    if (error.message?.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Tracking code already exists' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}
