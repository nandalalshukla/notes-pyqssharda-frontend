import type { User } from "./api/user/user.api";

/** Auth endpoints historically returned `id`; the client uses `_id`. */
export type AuthUserPayload = Omit<User, "_id"> & {
  _id?: string;
  id?: string;
};

export function normalizeAuthUser(
  user: AuthUserPayload | null | undefined,
): User | null {
  if (!user) return null;
  const userId = user._id || user.id;
  if (!userId) return null;
  return { ...user, _id: userId };
}
