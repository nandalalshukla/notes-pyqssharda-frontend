import type { User } from "./api/user/user.api";

/** Auth endpoints historically returned `id`; the client uses `_id`. */
export type AuthUserPayload = Omit<User, "_id"> & {
  _id?: string;
  id?: string;
};

export function normalizeAuthUser(
  user: AuthUserPayload | null | undefined,
): User | null {
  // A successful HTTP response or persisted user alone cannot establish auth.
  if (!user || user.isEmailVerified !== true) return null;
  const userId = user._id || user.id;
  if (!userId) return null;
  return { ...user, _id: userId };
}
