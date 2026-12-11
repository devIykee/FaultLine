import 'server-only';
import { NextResponse } from 'next/server';

/** Mainnet's CAIP-2 id, which Blink clients read from X-Blockchain-Ids. */
export const SOLANA_MAINNET = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';

/** CORS headers the Actions spec requires on every Action route and actions.json, plus the action headers. */
export const ACTION_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'Access-Control-Expose-Headers': 'X-Action-Version, X-Blockchain-Ids',
  'X-Action-Version': '2.4',
  'X-Blockchain-Ids': SOLANA_MAINNET,
};

export const actionJson = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: ACTION_HEADERS });

/** Action errors use the spec's ActionError shape: { message }. */
export const actionError = (message: string, status = 400) => actionJson({ message }, status);

export const actionOptions = () => new NextResponse(null, { status: 204, headers: ACTION_HEADERS });
