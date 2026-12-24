export type CommentsPolicy = 'everyone' | 'followers' | 'off';

export type ApiUser = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  /** Unique handle + shown name (same value for new accounts). */
  nickname?: string;
  bio: string;
  isPrivate: boolean;
  createdAt: string;
  avatarUri: string | null;
  authProvider: 'email' | 'google' | 'apple';
  emailVerified?: boolean;
  commentsPolicy?: CommentsPolicy;
  hideLikeCounts?: boolean;
  notifyLikes?: boolean;
  notifyComments?: boolean;
  notifyFollows?: boolean;
  notifyReminder?: boolean;
  reminderHour?: number;
};

export type ApiPost = {
  id: string;
  authorId: string;
  dayKey: string;
  imageUri: string;
  /** MIME from media row (image/* or video/*). */
  contentType?: string;
  caption: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string | null;
  confirmed?: boolean;
  createdAtLabel?: string;
  author?: {
    id: string;
    username: string;
    displayName: string;
    nickname?: string;
    avatarUri?: string | null;
  };
  likeCount?: number;
  commentCount?: number;
  likedByMe?: boolean;
  savedByMe?: boolean;
  hideLikeCount?: boolean;
  commentsDisabled?: boolean;
  canComment?: boolean;
  commentGateLabel?: string | null;
  locked?: boolean;
};

export type TodayStatus = {
  dayKey: string;
  locked: boolean;
  confirmedAt: string | null;
  post: ApiPost | null;
  canUpload: boolean;
  canEdit: boolean;
  canConfirm: boolean;
  canDelete: boolean;
};

async function parse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || '요청에 실패했어요.');
  }
  return data as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: 'include', cache: 'no-store' });
  return parse<T>(res);
}

export async function apiPostJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parse<T>(res);
}

export async function apiPatchJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parse<T>(res);
}

export async function apiDelete<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'DELETE',
    credentials: 'include',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return parse<T>(res);
}

export async function apiPostForm<T>(path: string, form: FormData): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  return parse<T>(res);
}
