'use client';

import { ProfileAvatar } from '@/components/web/ProfileAvatar';
import { displayHandle } from '@/lib/client/nickname';

export type StoryItem = {
  userId: string;
  username: string;
  displayName?: string;
  nickname?: string;
  avatarUri?: string | null;
  hasTodayPost: boolean;
  isSelf?: boolean;
};

export function StoriesTray({ stories }: { stories: StoryItem[] }) {
  if (!stories.length) return null;

  return (
    <div className="stories-tray" data-testid="stories-tray" role="list" aria-label="스토리">
      {stories.map((s, index) => {
        const label = displayHandle(s) || s.username;
        return (
          <div
            key={s.userId}
            className="stories-item"
            role="listitem"
            data-testid={s.isSelf ? 'story-self' : `story-${s.userId}`}
            data-has-today={s.hasTodayPost ? '1' : '0'}
            data-self={s.isSelf ? '1' : '0'}
          >
            <div className={`stories-ring${s.hasTodayPost ? ' stories-ring--active' : ''}`}>
              <ProfileAvatar name={label} uri={s.avatarUri} size={62} loading={index < 6 ? 'eager' : 'lazy'} />
            </div>
            <span className="stories-name">{s.isSelf ? '내 스토리' : label}</span>
          </div>
        );
      })}
    </div>
  );
}
