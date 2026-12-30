'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/components/web/AuthProvider';
import { CaptionSuggestions } from '@/components/web/CaptionSuggestions';
import { ConfirmReveal } from '@/components/web/ConfirmReveal';
import { CropStage } from '@/components/web/create/CropStage';
import { EditStage } from '@/components/web/create/EditStage';
import { PostMedia } from '@/components/web/PostMedia';
import {
  apiGet,
  apiPatchJson,
  apiPostForm,
  apiPostJson,
  type ApiPost,
  type ApiUser,
  type TodayStatus,
} from '@/lib/client/api';
import {
  DEFAULT_EDIT,
  exportEditedImage,
  loadImageFromFile,
  type AspectMode,
  type CropState,
  type EditState,
} from '@/lib/client/imageEdit';
import {
  readLookbackBgmTrackId,
  useLookbackBgmTrackId,
  writeLookbackBgmTrackId,
} from '@/lib/client/lookbackBgmPrefs';
import { readMediaPrefs } from '@/lib/client/mediaPrefs';
import {
  LOOKBACK_BGM_TRACKS,
  lookbackBgmSrc,
  type LookbackBgmTrackId,
} from '@/lib/lookbackBgm';
import { isVideoContentType, isVideoFile } from '@/lib/client/mediaKind';
import { invalidateAppData } from '@/lib/client/queryCache';
import { formatKstDateTime } from '@/lib/client/time';

const MAX_CAPTION = 2200;
const BGM_VOLUME = 0.18;
const CROSSFADE_MS = 420;

function sameAudioSrc(audio: HTMLAudioElement, src: string) {
  try {
    const current = new URL(audio.src, window.location.origin);
    return current.pathname + current.search === src;
  } catch {
    return audio.getAttribute('src') === src;
  }
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);
const ALLOWED_TYPES = new Set([...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES]);
const DRAFT_KEY = 'haru.upload.draft.v1';

type Step = 'pick' | 'crop' | 'edit' | 'caption' | 'sharing';

type Props = {
  status: TodayStatus;
  onStatusChange: (status: TodayStatus) => void;
  onFlowActiveChange?: (active: boolean) => void;
};

function validateMediaFile(next: File | null): string | null {
  if (!next) return null;
  if (!ALLOWED_TYPES.has(next.type)) {
    return 'JPEG, PNG, WebP, GIF, MP4, WebM만 올릴 수 있어요.';
  }
  if (next.size <= 0) {
    return '사진을 선택해 주세요.';
  }
  return null;
}

const DEFAULT_CROP: CropState = { scale: 1, offsetX: 0, offsetY: 0 };

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none">
      <path
        d="M5 7h14M10 7V5h4v2M8 7l.8 12h6.4L16 7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type DraftPayload = {
  step: Step;
  aspect: AspectMode;
  crop: CropState;
  edit: EditState;
  caption: string;
  isPrivate: boolean | null;
  hideLikeCount: boolean;
  commentsDisabled: boolean;
  imageDataUrl?: string;
};

export function UploadComposer({ status, onStatusChange, onFlowActiveChange }: Props) {
  const { user, setUser } = useAuth();
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const audioARef = useRef<HTMLAudioElement | null>(null);
  const audioBRef = useRef<HTMLAudioElement | null>(null);
  const activeSlotRef = useRef<0 | 1>(0);
  const bgmOnRef = useRef(false);
  const switchGenRef = useRef(0);
  const appliedTrackRef = useRef<LookbackBgmTrackId | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [step, setStep] = useState<Step>('pick');
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [aspect, setAspect] = useState<AspectMode>('1:1');
  const [crop, setCrop] = useState<CropState>(DEFAULT_CROP);
  const [edit, setEdit] = useState<EditState>(DEFAULT_EDIT);
  const [editedFile, setEditedFile] = useState<File | null>(null);
  const [editedPreview, setEditedPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState(status.post?.caption ?? '');
  const [privacyOverride, setPrivacyOverride] = useState<boolean | null>(null);
  const isPrivate = privacyOverride ?? Boolean(user?.isPrivate);
  const [bgmOn, setBgmOn] = useState(false);
  const lookbackBgmTrackId = useLookbackBgmTrackId();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [shareConfirmOpen, setShareConfirmOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const shareConfirmRef = useRef<HTMLDivElement | null>(null);
  const shareInFlightRef = useRef(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [hideLikeCount, setHideLikeCount] = useState(false);
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [seededUserId, setSeededUserId] = useState<string | null>(null);
  const [draftBanner, setDraftBanner] = useState(false);
  const [composerOpen, setComposerOpen] = useState(!status.post);
  if (user && seededUserId !== user.id) {
    setSeededUserId(user.id);
    setHideLikeCount(Boolean(status.post?.hideLikeCount ?? user.hideLikeCounts));
    setCommentsDisabled(Boolean(status.post?.commentsDisabled ?? user.commentsPolicy === 'off'));
  }

  useEffect(() => {
    const active = composerOpen && step !== 'pick';
    onFlowActiveChange?.(active);
    return () => onFlowActiveChange?.(false);
  }, [composerOpen, step, onFlowActiveChange]);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DRAFT_KEY)) setDraftBanner(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setDraftBanner(false);
  }, []);

  const resetComposer = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setEditedPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSourceFile(null);
    setImage(null);
    setAspect('1:1');
    setCrop(DEFAULT_CROP);
    setEdit({ ...DEFAULT_EDIT });
    setEditedFile(null);
    setStep('pick');
    setProgress(0);
    setError('');
    setHideLikeCount(false);
    setCommentsDisabled(false);
    setAdvancedOpen(false);
  }, []);

  async function saveDraftAndExit() {
    if (!image) {
      setExitOpen(false);
      resetComposer();
      if (status.post) setComposerOpen(false);
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('draft');
      ctx.drawImage(image, 0, 0);
      const imageDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const payload: DraftPayload = {
        step: step === 'sharing' ? 'caption' : step,
        aspect,
        crop,
        edit,
        caption,
        isPrivate: privacyOverride,
        hideLikeCount,
        commentsDisabled,
        imageDataUrl,
      };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
      setDraftBanner(true);
    } catch {
      setDraftBanner(false);
    }
    setExitOpen(false);
    resetComposer();
    setComposerOpen(true);
    setStep('pick');
  }

  async function resumeDraft() {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const payload = JSON.parse(raw) as DraftPayload;
      if (!payload.imageDataUrl) return;
      const res = await fetch(payload.imageDataUrl);
      const blob = await res.blob();
      const file = new File([blob], 'draft.jpg', { type: blob.type || 'image/jpeg' });
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const loaded = await loadImageFromFile(file);
      objectUrlRef.current = loaded.objectUrl;
      setSourceFile(file);
      setImage(loaded.image);
      setAspect(payload.aspect || '1:1');
      setCrop(payload.crop || DEFAULT_CROP);
      setEdit({ ...DEFAULT_EDIT, ...(payload.edit || {}) });
      setCaption(payload.caption || '');
      setPrivacyOverride(payload.isPrivate);
      setHideLikeCount(Boolean(payload.hideLikeCount));
      setCommentsDisabled(Boolean(payload.commentsDisabled));
      setStep(payload.step === 'pick' ? 'crop' : payload.step);
      setComposerOpen(true);
      setDraftBanner(false);
    } catch {
      setError('임시 저장을 불러오지 못했어요.');
    }
  }

  async function refreshStatus() {
    invalidateAppData();
    const data = await apiGet<TodayStatus>('/api/posts/today');
    onStatusChange(data);
    return data;
  }

  async function onPickFile(file: File | null) {
    const err = validateMediaFile(file);
    if (err || !file) {
      setError(err || '사진을 선택해 주세요.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      if (editedPreview) URL.revokeObjectURL(editedPreview);

      if (isVideoFile(file)) {
        const url = URL.createObjectURL(file);
        objectUrlRef.current = url;
        setSourceFile(file);
        setImage(null);
        setEditedFile(file);
        setEditedPreview(url);
        setCrop(DEFAULT_CROP);
        setEdit(DEFAULT_EDIT);
        setAspect('1:1');
        setStep('caption');
        setComposerOpen(true);
        return;
      }

      const loaded = await loadImageFromFile(file);
      objectUrlRef.current = loaded.objectUrl;
      setSourceFile(file);
      setImage(loaded.image);
      setEditedFile(null);
      setEditedPreview(null);
      setCrop(DEFAULT_CROP);
      setEdit(DEFAULT_EDIT);
      setAspect('1:1');
      setStep('crop');
      setComposerOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '이미지를 불러오지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function goCaption() {
    if (!image || !sourceFile) return;
    setBusy(true);
    setError('');
    try {
      const file = await exportEditedImage({
        image,
        aspect,
        crop,
        edit,
        mimeType: sourceFile.type,
        fileName: sourceFile.name,
      });
      if (editedPreview) URL.revokeObjectURL(editedPreview);
      const url = URL.createObjectURL(file);
      setEditedFile(file);
      setEditedPreview(url);
      setStep('caption');
    } catch (e) {
      setError(e instanceof Error ? e.message : '편집 적용에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  function closeShareConfirm() {
    if (busy) return;
    setShareConfirmOpen(false);
  }

  async function onShare() {
    if (busy || shareInFlightRef.current) return;
    if (!editedFile && !status.post) {
      setError('사진을 선택해 주세요.');
      return;
    }
    shareInFlightRef.current = true;
    setShareConfirmOpen(false);
    setBusy(true);
    setError('');
    setStep('sharing');
    setProgress(12);
    const tick = window.setInterval(() => {
      setProgress((p) => (p >= 88 ? p : p + 8));
    }, 180);
    try {
      if (user && isPrivate !== user.isPrivate) {
        const patched = await apiPatchJson<{ user: ApiUser }>('/api/profile', { isPrivate });
        setUser(patched.user);
      }
      setProgress(40);
      const form = new FormData();
      if (editedFile) form.append('image', editedFile);
      form.append('caption', caption);
      form.append('hideLikeCount', hideLikeCount ? '1' : '0');
      form.append('commentsDisabled', commentsDisabled ? '1' : '0');
      await apiPostForm<{ post: ApiPost }>('/api/posts/today', form);
      setProgress(100);
      clearDraft();
      try {
        sessionStorage.setItem('haru.upload.feedProgress', '1');
      } catch {
        /* ignore */
      }
      resetComposer();
      const next = await refreshStatus();
      setCaption(next.post?.caption ?? caption);
      setHideLikeCount(Boolean(next.post?.hideLikeCount));
      setCommentsDisabled(Boolean(next.post?.commentsDisabled));
      setComposerOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장에 실패했어요.');
      setStep('caption');
    } finally {
      window.clearInterval(tick);
      shareInFlightRef.current = false;
      setBusy(false);
    }
  }

  async function onCaptionOnlySave() {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('caption', caption);
      form.append('hideLikeCount', hideLikeCount ? '1' : '0');
      form.append('commentsDisabled', commentsDisabled ? '1' : '0');
      await apiPostForm<{ post: ApiPost }>('/api/posts/today', form);
      await refreshStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function onConfirm() {
    setBusy(true);
    setError('');
    setConfirmOpen(false);
    try {
      if (status.canEdit) {
        const form = new FormData();
        form.append('caption', caption);
        form.append('hideLikeCount', hideLikeCount ? '1' : '0');
        form.append('commentsDisabled', commentsDisabled ? '1' : '0');
        await apiPostForm<{ post: ApiPost }>('/api/posts/today', form);
      }
      await apiPostJson('/api/posts/today/confirm', {});
      setRevealOpen(true);
      await refreshStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : '확정에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!window.confirm('오늘 사진을 삭제할까요?')) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/posts/today', { method: 'DELETE', credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || '삭제 실패');
      resetComposer();
      await refreshStatus();
      setComposerOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '삭제에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  function bgmAudios() {
    return [audioARef.current, audioBRef.current] as const;
  }

  function activeBgmAudio() {
    return bgmAudios()[activeSlotRef.current];
  }

  function idleBgmAudio() {
    return bgmAudios()[activeSlotRef.current === 0 ? 1 : 0];
  }

  function applyBgmVolume(audio: HTMLAudioElement | null, volume = BGM_VOLUME) {
    if (!audio) return;
    audio.volume = volume;
  }

  useEffect(() => {
    bgmOnRef.current = bgmOn;
  }, [bgmOn]);

  useEffect(() => {
    if (step !== 'caption' && step !== 'sharing') {
      switchGenRef.current += 1;
      audioARef.current?.pause();
      audioBRef.current?.pause();
      if (bgmOnRef.current) {
        bgmOnRef.current = false;
        setBgmOn(false);
      }
      return;
    }
    const src = lookbackBgmSrc(readLookbackBgmTrackId());
    applyBgmVolume(audioARef.current);
    applyBgmVolume(audioBRef.current);
    const audio = audioARef.current;
    if (audio && !audio.getAttribute('src')) {
      audio.src = src;
      applyBgmVolume(audio);
    }
    appliedTrackRef.current = readLookbackBgmTrackId();
    const audioA = audioARef.current;
    const audioB = audioBRef.current;
    return () => {
      switchGenRef.current += 1;
      audioA?.pause();
      audioB?.pause();
    };
  }, [step]);

  useEffect(() => {
    if (appliedTrackRef.current === lookbackBgmTrackId) return;
    appliedTrackRef.current = lookbackBgmTrackId;
    void switchBgmTrack(lookbackBgmTrackId, false);
    // switchBgmTrack closes over refs; track id is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookbackBgmTrackId]);

  async function switchBgmTrack(nextId: LookbackBgmTrackId, persist: boolean) {
    const src = lookbackBgmSrc(nextId);
    if (persist) writeLookbackBgmTrackId(nextId);
    const gen = ++switchGenRef.current;
    const active = activeBgmAudio();
    if (!active) return;

    if (!bgmOnRef.current) {
      idleBgmAudio()?.pause();
      if (!sameAudioSrc(active, src)) {
        active.src = src;
        active.load();
      }
      applyBgmVolume(active);
      return;
    }

    if (sameAudioSrc(active, src) && !active.paused) return;

    const incoming = idleBgmAudio();
    if (!incoming) {
      active.src = src;
      applyBgmVolume(active);
      try {
        await active.play();
      } catch {
        setBgmOn(false);
        bgmOnRef.current = false;
      }
      return;
    }

    incoming.src = src;
    incoming.currentTime = 0;
    incoming.loop = true;
    applyBgmVolume(incoming, 0);
    try {
      await incoming.play();
    } catch {
      if (gen !== switchGenRef.current) return;
      return;
    }
    if (gen !== switchGenRef.current) {
      incoming.pause();
      return;
    }

    const started = performance.now();
    while (performance.now() - started < CROSSFADE_MS) {
      if (gen !== switchGenRef.current) {
        incoming.pause();
        return;
      }
      const t = Math.min(1, (performance.now() - started) / CROSSFADE_MS);
      active.volume = BGM_VOLUME * (1 - t);
      incoming.volume = BGM_VOLUME * t;
      await wait(32);
    }
    if (gen !== switchGenRef.current) {
      incoming.pause();
      return;
    }
    active.pause();
    applyBgmVolume(active);
    applyBgmVolume(incoming);
    activeSlotRef.current = activeSlotRef.current === 0 ? 1 : 0;
  }

  function toggleBgm() {
    const audio = activeBgmAudio();
    if (!audio) return;
    if (bgmOn) {
      switchGenRef.current += 1;
      audioARef.current?.pause();
      audioBRef.current?.pause();
      setBgmOn(false);
      bgmOnRef.current = false;
      return;
    }
    const src = lookbackBgmSrc(lookbackBgmTrackId);
    if (!sameAudioSrc(audio, src)) {
      audio.src = src;
    }
    applyBgmVolume(audio);
    void audio
      .play()
      .then(() => {
        setBgmOn(true);
        bgmOnRef.current = true;
      })
      .catch(() => {
        setBgmOn(false);
        bgmOnRef.current = false;
      });
  }

  const lockedNoPost = status.locked && !status.post;
  const showEditor = status.canUpload || status.canEdit;
  const captionDirty = caption !== (status.post?.caption ?? '');
  const manageMode = Boolean(status.post) && !composerOpen;
  const imageSrc = editedPreview || status.post?.imageUri || null;
  const uploadedLabel = status.post
    ? status.post.createdAtLabel || formatKstDateTime(status.post.createdAt)
    : null;

  const headerTitle =
    step === 'crop'
      ? '자르기'
      : step === 'edit'
        ? '편집'
        : step === 'caption' || step === 'sharing'
          ? '새 게시물'
          : manageMode
            ? '오늘의 한 장'
            : '새 게시물';

  const canNext =
    (step === 'crop' && image) ||
    (step === 'edit' && image) ||
    (step === 'caption' && (editedFile || status.post));

  function onHeaderPrimary() {
    if (busy) return;
    if (step === 'crop') setStep('edit');
    else if (step === 'edit') void goCaption();
    else if (step === 'caption') {
      if (readMediaPrefs().confirmUpload) setShareConfirmOpen(true);
      else void onShare();
    }
  }

  useEffect(() => {
    if (!shareConfirmOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const card = shareConfirmRef.current;
    const focusTarget =
      card?.querySelector<HTMLElement>('[data-testid="upload-share-confirm"]') ||
      card?.querySelector<HTMLElement>('button');
    focusTarget?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!busy) setShareConfirmOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !card) return;
      const focusable = Array.from(
        card.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'),
      ).filter((el) => !el.hasAttribute('disabled'));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [shareConfirmOpen, busy]);

  function onHeaderBack() {
    if (busy) return;
    if (step === 'crop') {
      setExitOpen(true);
      return;
    }
    if (step === 'edit') {
      setStep('crop');
      return;
    }
    if (step === 'caption') {
      // Videos skip crop/edit; back returns to pick.
      if (isVideoFile(sourceFile) || isVideoFile(editedFile)) {
        setExitOpen(true);
        return;
      }
      setStep('edit');
    }
  }

  return (
    <div className="upload-root" data-testid="upload-composer">
      <header className="upload-topbar lg-bar">
        {composerOpen && step !== 'pick' && step !== 'sharing' ? (
          <button type="button" className="upload-top-btn" onClick={onHeaderBack} aria-label="뒤로">
            <span aria-hidden>‹</span>
          </button>
        ) : (
          <span className="upload-top-spacer" />
        )}
        <h1>{headerTitle}</h1>
        {composerOpen && step !== 'pick' && step !== 'sharing' ? (
          <button
            type="button"
            className="upload-top-next"
            disabled={busy || !canNext}
            onClick={onHeaderPrimary}
            data-testid="upload-next"
          >
            {step === 'caption' ? '저장' : '다음'}
          </button>
        ) : (
          <span className="upload-top-spacer" />
        )}
      </header>
      {composerOpen && (step === 'crop' || step === 'edit' || step === 'caption') ? (
        <div className="upload-step-dots" aria-hidden>
          <span className={step === 'crop' ? 'on' : ''} />
          <span className={step === 'edit' ? 'on' : ''} />
          <span className={step === 'caption' ? 'on' : ''} />
        </div>
      ) : null}

      <div className="upload-page">
        {lockedNoPost ? (
          <p className="tagline" style={{ textAlign: 'left' }}>
            오늘 사진을 확정한 뒤 삭제했어요. 오늘은 다시 올릴 수 없습니다.
          </p>
        ) : null}

        {manageMode ? (
          <div className="upload-manage" data-testid="upload-manage">
            {imageSrc ? (
              <div className={`upload-manage-media${status.canEdit ? ' has-photo-change' : ''}`}>
                <PostMedia
                  src={imageSrc}
                  contentType={status.post?.contentType}
                  forceVideo={isVideoContentType(status.post?.contentType)}
                  className="upload-manage-img post-img"
                  widthHint={640}
                  loading="eager"
                  data-testid="upload-manage-media"
                />
                {status.canEdit ? (
                  <button
                    type="button"
                    className="upload-photo-change"
                    disabled={busy}
                    data-testid="upload-photo-change"
                    onClick={() => {
                      resetComposer();
                      setComposerOpen(true);
                    }}
                  >
                    사진 변경
                  </button>
                ) : null}
              </div>
            ) : null}
            {uploadedLabel ? (
              <p className="tagline" style={{ textAlign: 'left', marginTop: 8 }}>
                저장 {uploadedLabel}
              </p>
            ) : null}
            {status.canEdit ? (
              <div className={`upload-caption-box${captionDirty ? ' is-dirty' : ''}`}>
                <textarea
                  className="auth-input upload-caption"
                  placeholder="캡션 작성…"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.slice(0, MAX_CAPTION))}
                  disabled={busy}
                  maxLength={MAX_CAPTION}
                  aria-label="캡션"
                />
                {captionDirty ? (
                  <button
                    className="upload-caption-edit"
                    type="button"
                    disabled={busy}
                    data-testid="upload-caption-edit"
                    onClick={() => void onCaptionOnlySave()}
                  >
                    {busy ? '저장 중…' : '수정 하기'}
                  </button>
                ) : null}
              </div>
            ) : status.post?.caption ? (
              <p className="upload-manage-caption" data-testid="upload-manage-caption">
                {status.post.caption}
              </p>
            ) : null}
            {status.canConfirm ? (
              <button
                className="auth-btn"
                type="button"
                style={{ marginTop: 10 }}
                disabled={busy}
                onClick={() => setConfirmOpen(true)}
              >
                오늘의 사진 확정
              </button>
            ) : null}
            {status.canDelete ? (
              <button
                className="upload-delete-text"
                type="button"
                disabled={busy}
                data-testid="upload-delete"
                onClick={() => void onDelete()}
              >
                <TrashIcon />
                삭제
              </button>
            ) : null}
          </div>
        ) : null}

        {composerOpen && showEditor && !lockedNoPost ? (
          <>
            {step === 'pick' ? (
              <div className="upload-pick upload-stage-enter" data-testid="upload-pick-stage">
                <img className="upload-brand" src="/brand-mark.png" alt="하루한장" width={88} height={88} />
                <h2 className="upload-pick-title">오늘의 한 장</h2>
                <p className="tagline">갤러리 또는 카메라로 시작해 보세요</p>
                {draftBanner ? (
                  <button
                    type="button"
                    className="upload-draft-banner"
                    data-testid="upload-resume-draft"
                    onClick={() => void resumeDraft()}
                  >
                    임시 저장된 게시물 이어서 편집
                  </button>
                ) : null}
                <div className="upload-pick-actions">
                  <button
                    type="button"
                    className="auth-btn"
                    disabled={busy}
                    onClick={() => galleryRef.current?.click()}
                    data-testid="upload-gallery"
                  >
                    갤러리
                  </button>
                  <button
                    type="button"
                    className="auth-btn outline"
                    disabled={busy}
                    onClick={() => cameraRef.current?.click()}
                    data-testid="upload-camera"
                  >
                    카메라
                  </button>
                </div>
                <input
                  ref={galleryRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                  hidden
                  onChange={(e) => {
                    const next = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    void onPickFile(next);
                  }}
                />
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*,video/*"
                  capture="environment"
                  hidden
                  onChange={(e) => {
                    const next = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    void onPickFile(next);
                  }}
                />
              </div>
            ) : null}

            {step === 'crop' && image ? (
              <CropStage
                image={image}
                aspect={aspect}
                crop={crop}
                onAspectChange={(a) => {
                  setAspect(a);
                  setCrop(DEFAULT_CROP);
                }}
                onCropChange={setCrop}
              />
            ) : null}

            {step === 'edit' && image ? (
              <EditStage image={image} aspect={aspect} crop={crop} edit={edit} onEditChange={setEdit} />
            ) : null}

            {(step === 'caption' || step === 'sharing') && editedPreview ? (
              <div className="upload-caption-stage upload-stage-enter" data-testid="upload-caption-stage">
                <div className="upload-caption-head">
                  <div className="upload-caption-user">
                    <span className="upload-avatar" aria-hidden>
                      {(user?.username || '?').slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <p className="upload-caption-username">{user?.username}</p>
                      <p className="upload-meta-note">오늘의 한 장</p>
                    </div>
                  </div>
                  <div className="upload-caption-thumb">
                    <PostMedia
                      src={editedPreview}
                      contentType={editedFile?.type || sourceFile?.type}
                      forceVideo={isVideoFile(editedFile) || isVideoFile(sourceFile)}
                      data-testid="upload-caption-media"
                    />
                  </div>
                </div>
                <textarea
                  className="auth-input upload-caption"
                  placeholder="캡션 작성…"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.slice(0, MAX_CAPTION))}
                  disabled={busy || step === 'sharing'}
                  maxLength={MAX_CAPTION}
                  aria-label="캡션"
                />
                <p className="upload-char-count" data-testid="upload-char-count">
                  {caption.length}/{MAX_CAPTION}
                </p>
                <CaptionSuggestions
                  file={editedFile}
                  caption={caption}
                  onApply={setCaption}
                  maxLength={MAX_CAPTION}
                />

                <div
                  className="upload-meta-card lg-card upload-bgm-card"
                  data-testid="upload-bgm"
                  data-bgm-track={lookbackBgmTrackId}
                  data-bgm-playing={bgmOn ? 'true' : 'false'}
                >
                  <div className="upload-bgm-head">
                    <div>
                      <p className="upload-meta-title">Memories BGM</p>
                      <p className="upload-meta-note">슬라이드쇼 배경음악</p>
                    </div>
                    <button
                      type="button"
                      className="upload-meta-btn"
                      onClick={toggleBgm}
                      data-testid="upload-bgm-preview"
                    >
                      {bgmOn ? '정지' : '미리듣기'}
                    </button>
                  </div>
                  <div
                    className="lookback-bgm-picker upload-bgm-picker"
                    role="radiogroup"
                    aria-label="배경음"
                    data-testid="upload-bgm-picker"
                  >
                    {LOOKBACK_BGM_TRACKS.map((track) => {
                      const selected = track.id === lookbackBgmTrackId;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={selected ? 'active' : ''}
                          data-testid={`upload-bgm-track-${track.id}`}
                          onClick={() => {
                            if (track.id === lookbackBgmTrackId) return;
                            appliedTrackRef.current = track.id;
                            void switchBgmTrack(track.id, true);
                          }}
                        >
                          {track.label}
                        </button>
                      );
                    })}
                  </div>
                  <audio ref={audioARef} loop preload="none" data-testid="upload-bgm-audio" />
                  <audio ref={audioBRef} loop preload="none" data-testid="upload-bgm-audio-alt" />
                </div>

                <div className="upload-meta-card lg-card" data-testid="upload-visibility">
                  <div>
                    <p className="upload-meta-title">공개 범위</p>
                    <p className="upload-meta-note">
                      {isPrivate ? '비공개 계정 — 나만 볼 수 있어요.' : '전체 공개 — 탐색/피드에 노출돼요.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`upload-toggle${isPrivate ? '' : ' on'}`}
                    aria-pressed={!isPrivate}
                    disabled={busy || step === 'sharing'}
                    onClick={() => setPrivacyOverride(!isPrivate)}
                  >
                    {isPrivate ? '비공개' : '공개'}
                  </button>
                </div>

                <div className="upload-advanced lg-card" data-testid="upload-advanced">
                  <button
                    type="button"
                    className="upload-advanced-toggle"
                    onClick={() => setAdvancedOpen((v) => !v)}
                    aria-expanded={advancedOpen}
                  >
                    <span>
                      <span className="upload-meta-title">고급 설정</span>
                      <span className="upload-meta-note">좋아요 수, 댓글</span>
                    </span>
                    <span className="upload-advanced-chevron" aria-hidden>
                      {advancedOpen ? '▴' : '▾'}
                    </span>
                  </button>
                  {advancedOpen ? (
                    <div className="upload-advanced-body">
                      <label className="upload-switch-row">
                        <span>
                          <strong>좋아요 수 숨기기</strong>
                          <em>다른 사람에게 좋아요 수를 숨겨요. 나는 볼 수 있어요.</em>
                        </span>
                        <input
                          type="checkbox"
                          checked={hideLikeCount}
                          disabled={busy || step === 'sharing'}
                          onChange={(e) => setHideLikeCount(e.target.checked)}
                        />
                      </label>
                      <label className="upload-switch-row">
                        <span>
                          <strong>댓글 끄기</strong>
                          <em>이 게시물에 댓글을 달 수 없게 해요.</em>
                        </span>
                        <input
                          type="checkbox"
                          checked={commentsDisabled}
                          disabled={busy || step === 'sharing'}
                          onChange={(e) => setCommentsDisabled(e.target.checked)}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>

                {step === 'sharing' ? (
                  <div className="upload-progress" data-testid="upload-progress">
                    <div className="upload-progress-track">
                      <div className="upload-progress-bar" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="tagline">저장하는 중… {progress}%</p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}

        {error ? <p className="auth-error">{error}</p> : null}
      </div>

      {shareConfirmOpen ? (
        <div
          className="upload-dialog"
          role="presentation"
          data-testid="upload-share-confirm-dialog"
          onClick={() => closeShareConfirm()}
        >
          <div
            ref={shareConfirmRef}
            className="upload-dialog-card lg lg-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-share-confirm-title"
            aria-describedby="upload-share-confirm-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <p id="upload-share-confirm-title" className="upload-dialog-title">
              오늘의 한 장을 저장할까요?
            </p>
            <p id="upload-share-confirm-desc" className="upload-dialog-copy">
              아직 나만 볼 수 있어요. 확정하면 피드에 공개되고, 그 전까지는 캡션과 사진을 바꿀 수 있어요.
            </p>
            <button
              className="auth-btn"
              type="button"
              disabled={busy}
              onClick={() => void onShare()}
              data-testid="upload-share-confirm"
            >
              {busy ? '저장하는 중…' : '저장하기'}
            </button>
            <button
              className="auth-btn outline"
              type="button"
              style={{ marginTop: 8 }}
              disabled={busy}
              onClick={() => closeShareConfirm()}
              data-testid="upload-share-cancel"
            >
              취소
            </button>
          </div>
        </div>
      ) : null}

      {revealOpen ? (
        <ConfirmReveal
          imageUri={status.post?.imageUri ?? imageSrc}
          onDone={() => setRevealOpen(false)}
        />
      ) : null}

      {confirmOpen ? (
        <div className="upload-dialog" role="dialog" aria-modal="true" data-testid="upload-day-confirm-dialog">
          <div className="upload-dialog-card lg lg-sheet">
            <p className="upload-dialog-title">오늘의 사진 확정</p>
            <p className="upload-dialog-copy">확정하면 수정·재업로드가 불가해요.</p>
            <button className="auth-btn" type="button" disabled={busy} onClick={() => void onConfirm()}>
              확정하기
            </button>
            <button
              className="auth-btn outline"
              type="button"
              style={{ marginTop: 8 }}
              onClick={() => setConfirmOpen(false)}
            >
              취소
            </button>
          </div>
        </div>
      ) : null}

      {exitOpen ? (
        <div className="upload-dialog" role="dialog" aria-modal="true" data-testid="upload-exit-dialog">
          <div className="upload-dialog-card lg lg-sheet">
            <p>게시물을 임시 저장할까요?</p>
            <button
              className="auth-btn"
              type="button"
              onClick={() => void saveDraftAndExit()}
              data-testid="upload-save-draft"
            >
              임시 저장
            </button>
            <button
              className="auth-btn outline"
              type="button"
              style={{ marginTop: 8 }}
              data-testid="upload-discard-draft"
              onClick={() => {
                clearDraft();
                setExitOpen(false);
                resetComposer();
                if (status.post) setComposerOpen(false);
              }}
            >
              삭제하고 나가기
            </button>
            <button
              className="auth-btn outline"
              type="button"
              style={{ marginTop: 8 }}
              onClick={() => setExitOpen(false)}
            >
              계속 편집
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
