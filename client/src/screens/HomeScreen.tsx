import { ARTWORK_ASSETS } from '@/assets';
import { Button } from '@/components/Button';
import { NavBar } from '@/components/NavBar';
import { useLanguage } from '@/hooks/useLanguage';

export interface HomeScreenProps {
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  notice?: string;
  onDismissNotice?: () => void;
}

/**
 * Home / landing screen (`Section 01 · Home`) with EN | VI switcher,
 * full-bleed moonlit forest hero artwork, headline, Create/Join CTAs, and 3-15 player metadata.
 */
export function HomeScreen({
  onCreateRoom,
  onJoinRoom,
  notice,
  onDismissNotice,
}: HomeScreenProps) {
  const { t } = useLanguage();

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <NavBar variant="home" />

      <div className="w-full bg-[var(--color-background-primary)] overflow-hidden shrink-0">
        <img
          src={ARTWORK_ASSETS.moonlitForest}
          alt=""
          aria-hidden="true"
          width={390}
          height={292}
          className="w-full max-h-[210px] object-cover h-auto block select-none"
        />
      </div>

      <main className="flex-1 px-[20px] pt-[10px] pb-[20px] flex flex-col items-center justify-between gap-[18px]">
        <div className="w-full flex flex-col items-center text-center gap-[8px]">
          <p className="w-full text-[11px] leading-[16.5px] font-semibold tracking-[0.04em] uppercase text-[var(--color-contents-accent)]">
            {t('home.eyebrow')}
          </p>
          <h1 className="w-full font-serif-display text-[32px] leading-[36px] font-normal text-[var(--color-contents-primary)]">
            {t('home.headline')}
          </h1>
          <p className="w-full text-[15px] leading-[22px] font-normal text-[var(--color-contents-secondary)]">
            {t('home.subtitle')}
          </p>
        </div>

        <div className="w-full flex flex-col items-center gap-[16px]">
          {notice && (
            <div
              role="status"
              className="w-full rounded-[var(--radius-12)] bg-[var(--color-surface-primary)] border border-[var(--color-status-error)]/60 px-[14px] py-[10px] flex items-center justify-between gap-[10px]"
            >
              <p className="text-[12px] leading-[18px] text-[var(--color-status-error)]">
                {notice}
              </p>
              {onDismissNotice && (
                <button
                  type="button"
                  onClick={onDismissNotice}
                  aria-label="Dismiss"
                  className="touch-target shrink-0 text-[12px] leading-[18px] text-[var(--color-contents-secondary)] hover:text-[var(--color-contents-primary)] cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          <div className="w-full flex flex-col gap-[12px]">
            <Button variant="primary" onClick={onCreateRoom}>
              {t('home.createRoom')}
            </Button>
            <Button variant="secondary" onClick={onJoinRoom}>
              {t('home.joinRoom')}
            </Button>
          </div>

          <div className="w-full flex flex-col items-center text-center gap-[12px] text-[var(--color-contents-secondary)]">
            <p className="w-full text-[12px] leading-[18px] font-normal">
              {t('home.metaLine')}
            </p>
            <p className="w-full text-[10px] leading-[15px] font-normal">
              {t('home.footerNote')}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
