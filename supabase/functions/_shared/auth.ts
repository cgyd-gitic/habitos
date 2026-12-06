import { admin } from './admin.ts';

/** Devuelve el id del usuario del JWT de la petición, o null. */
export async function userFromRequest(req: Request): Promise<string | null> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}
