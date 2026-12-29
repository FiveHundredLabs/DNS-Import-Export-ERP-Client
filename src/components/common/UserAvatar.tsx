import { useEffect, useState } from 'react';
import { cn } from '../../utils/cn';
import {
  getCachedAvatarUrl,
  getUserInitials,
  isProtectedAvatarPath,
  resolveAvatarUrl,
} from '../../utils/avatarCache';

export interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  alt?: string;
  className?: string;
  imageClassName?: string;
  fallbackClassName?: string;
  initialsCount?: 1 | 2;
}

/**
 * Consistent reusable user avatar component used across the entire ERP
 * (header, profile menu, profile page, user lists, areas, audit log, pickers, wallet, mobile nav).
 * Uses deduplicated authenticated Blob caching so each user's avatar is fetched once per version.
 */
export function UserAvatar({
  src,
  name,
  alt,
  className,
  imageClassName,
  fallbackClassName,
  initialsCount = 2,
}: UserAvatarProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => getCachedAvatarUrl(src));
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
    if (!src || !src.trim()) {
      setResolvedSrc(null);
      return;
    }

    if (!isProtectedAvatarPath(src)) {
      setResolvedSrc(src.trim());
      return;
    }

    const cached = getCachedAvatarUrl(src);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }

    let cancelled = false;
    void resolveAvatarUrl(src).then((url) => {
      if (!cancelled) {
        setResolvedSrc(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [src]);

  const rawInitials = getUserInitials(name);
  const initials = initialsCount === 1 ? rawInitials.slice(0, 1) : rawInitials;
  const label = alt || name || 'User';

  return (
    <div
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-primary-foreground font-bold select-none',
        className,
      )}
    >
      {resolvedSrc && !hasError ? (
        <img
          src={resolvedSrc}
          alt={label}
          loading="lazy"
          decoding="async"
          onError={() => setHasError(true)}
          className={cn('h-full w-full object-cover', imageClassName)}
        />
      ) : (
        <span className={cn('leading-none tracking-wide', fallbackClassName)} aria-hidden="true">
          {initials}
        </span>
      )}
    </div>
  );
}
