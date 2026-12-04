import { mcp } from '@/lib/server/mcp';

type Ctx = { params: Promise<{ path: string[] }> };
const handle = async (req: Request, { params }: Ctx) => mcp(req, (await params).path);

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
export const OPTIONS = handle;
