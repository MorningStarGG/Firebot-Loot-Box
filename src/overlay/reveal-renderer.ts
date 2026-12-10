import type { EventData, LootBoxItem } from '../types/types';

/** Serialized into the overlay dependency. Uses only its arguments and browser APIs. */
export function renderLootReveal(
    event: EventData,
    container: HTMLElement,
    complete: () => void,
    acknowledge: () => void,
    registerCleanup: (dispose: () => void) => void,
) {
    const timers = new Set<number>();
    let disposed = false;
    registerCleanup(() => {
        disposed = true;
        for (const timer of timers) window.clearTimeout(timer);
        timers.clear();
    });
    const queue = (delay: number, fn: () => void) => {
        const timer = window.setTimeout(
            () => {
                timers.delete(timer);
                if (!disposed) fn();
            },
            Math.max(0, Math.min(2147483647, delay)),
        );
        timers.add(timer);
    };
    const { props } = event;
    const showGiftBox = props.showGiftBox !== false;
    const showRewardPopup = props.showRewardPopup !== false;
    const showItemContent = props.showItemContent !== false;
    container.classList.toggle('msgg-no-background', Boolean(props.hideBackground));
    container.classList.toggle('msgg-hide-gift-box', !showGiftBox);
    container.classList.toggle('msgg-hide-reward-popup', !showRewardPopup);
    container.classList.toggle('msgg-hide-item-content', !showItemContent);
    const lootboxEl = container.querySelector<HTMLElement>('.lootbox');
    const particlesContainer = container.querySelector<HTMLElement>('.particles-container');
    const flashOverlay = container.querySelector<HTMLElement>('.flash-overlay');
    const rewardDisplay = container.querySelector<HTMLElement>('.reward-display');
    const rewardCard = container.querySelector<HTMLElement>('.reward-card');
    const rewardNameEl = container.querySelector<HTMLElement>('.reward-name');
    const rewardSubtitleEl = container.querySelector<HTMLElement>('.reward-subtitle');
    const rewardValueEl = container.querySelector<HTMLElement>('.reward-value');
    const rewardImageWrapper = container.querySelector<HTMLElement>('.reward-image');
    const rewardImageEl = rewardImageWrapper?.querySelector<HTMLImageElement>('img');
    const rewardImageFallback = rewardImageWrapper?.querySelector<HTMLElement>('.reward-image-fallback');
    const rewardGlow = container.querySelector<HTMLElement>('.reward-glow');
    if (
        !lootboxEl ||
        !particlesContainer ||
        !flashOverlay ||
        !rewardDisplay ||
        !rewardCard ||
        !rewardNameEl ||
        !rewardImageWrapper ||
        !rewardImageEl ||
        !rewardImageFallback
    ) {
        throw new Error('Loot reveal template is incomplete');
    }
    const clampChannel = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
    const toHex = (value: number) => value.toString(16).padStart(2, '0');
    const parseHex = (color: string) => {
        if (!color) {
            return null;
        }
        const trimmed = color.trim();
        const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
        if (!match) {
            return null;
        }
        let hex = match[1];
        if (hex.length === 3) {
            hex = hex
                .split('')
                .map((c) => c + c)
                .join('');
        }
        const value = Number.parseInt(hex, 16);
        if (Number.isNaN(value)) {
            return null;
        }
        return {
            r: (value >> 16) & 255,
            g: (value >> 8) & 255,
            b: value & 255,
            hex: `#${hex.toLowerCase()}`,
        };
    };
    const lightenColor = (color: string, amount: number) => {
        const parsed = parseHex(color);
        if (!parsed) {
            return color;
        }
        const r = clampChannel(parsed.r + (255 - parsed.r) * amount);
        const g = clampChannel(parsed.g + (255 - parsed.g) * amount);
        const b = clampChannel(parsed.b + (255 - parsed.b) * amount);
        return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    };
    const darkenColor = (color: string, amount: number) => {
        const parsed = parseHex(color);
        if (!parsed) {
            return color;
        }
        const r = clampChannel(parsed.r * (1 - amount));
        const g = clampChannel(parsed.g * (1 - amount));
        const b = clampChannel(parsed.b * (1 - amount));
        return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    };
    const withOpacity = (color: string, alpha: number) => {
        const parsed = parseHex(color);
        if (!parsed) {
            return color;
        }
        return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${alpha})`;
    };
    const baseAccent = props.accentColor || '#fbbf24';
    const baseGlow = props.glowColor || baseAccent;
    const accentLight = lightenColor(baseAccent, 0.35);
    const accentDark = darkenColor(baseAccent, 0.25);
    const glowSoft = lightenColor(baseGlow, 0.4);
    const glowStrong = lightenColor(baseGlow, 0.6);
    const glowAlpha = withOpacity(baseGlow, 0.22);
    const glowStrongAlpha = withOpacity(glowStrong, 0.38);
    const beamStrong = withOpacity(baseGlow, 0.85);
    const beamSoft = withOpacity(glowSoft, 0.55);
    const boxBodyColor = props.boxBodyColor || baseAccent;
    const boxLidColor = props.boxLidColor || boxBodyColor;
    const boxBorderColor = props.boxBorderColor || baseAccent;
    const boxBandColor = props.boxBandColor || '#ffffff';
    const boxIconColor = props.boxIconColor || '#ffffff';
    const boxShineColor = props.boxShineColor || '#ffffff';
    container.style.setProperty('--bg-start', props.backgroundGradientStart || '#090e36');
    container.style.setProperty('--bg-end', props.backgroundGradientEnd || '#2a0c41');
    container.style.setProperty('--font-family', props.fontFamily || "'Montserrat', sans-serif");
    container.style.setProperty('--accent-color', baseAccent);
    container.style.setProperty('--accent-light', accentLight);
    container.style.setProperty('--accent-dark', accentDark);
    container.style.setProperty('--glow-color', baseGlow);
    container.style.setProperty('--glow-soft', glowSoft);
    container.style.setProperty('--glow-strong', glowStrong);
    container.style.setProperty('--glow-alpha', glowAlpha);
    container.style.setProperty('--glow-strong-alpha', glowStrongAlpha);
    container.style.setProperty('--beam-strong', beamStrong);
    container.style.setProperty('--beam-soft', beamSoft);
    container.style.setProperty('--text-color', props.textColor || '#ffffff');
    container.style.setProperty('--subtitle-color', props.subtitleColor || '#ffa94d');
    container.style.setProperty('--value-color', props.valueColor || '#ffe8a3');
    container.style.setProperty('--box-body-color', boxBodyColor);
    container.style.setProperty('--box-body-light', lightenColor(boxBodyColor, 0.35));
    container.style.setProperty('--box-body-dark', darkenColor(boxBodyColor, 0.25));
    container.style.setProperty('--box-lid-color', boxLidColor);
    container.style.setProperty('--box-lid-light', lightenColor(boxLidColor, 0.35));
    container.style.setProperty('--box-lid-dark', darkenColor(boxLidColor, 0.25));
    container.style.setProperty('--box-border-color', boxBorderColor);
    container.style.setProperty('--box-band-strong', withOpacity(boxBandColor, 0.7));
    container.style.setProperty('--box-band-soft', withOpacity(boxBandColor, 0.1));
    container.style.setProperty('--box-icon-color', withOpacity(boxIconColor, 0.92));
    container.style.setProperty('--box-icon-glow', withOpacity(boxIconColor, 0.9));
    container.style.setProperty('--box-shine-color-alpha', withOpacity(boxShineColor, 0.45));
    rewardNameEl.textContent = '';
    if (rewardSubtitleEl) {
        rewardSubtitleEl.textContent = '';
        rewardSubtitleEl.style.display = 'none';
    }
    if (rewardValueEl) {
        rewardValueEl.textContent = '';
        rewardValueEl.style.display = 'none';
    }
    rewardImageEl.style.display = 'none';
    rewardImageFallback.style.display = 'flex';
    rewardImageFallback.textContent = '?';
    const resolveImageUrl = (item: LootBoxItem) => {
        if (item.imageMode === 'local' && item.imageToken) {
            return new URL(`/resource/${encodeURIComponent(item.imageToken)}`, location.href).href;
        }
        return item.imageUrl || '';
    };
    const selectedItem = event.selectedItem;
    if (!selectedItem) {
        console.warn(
            'Advanced Loot Box: no item selected for reveal. Ensure the Advanced Loot Box Manager effect has opened a box and an item is available.',
        );
        return;
    }
    const rewardAccent = selectedItem.accentColor || baseAccent;
    const rewardAccentLight = lightenColor(rewardAccent, 0.4);
    const rewardAccentAlpha = withOpacity(rewardAccent, 0.35);
    const rewardAccentStrong = withOpacity(rewardAccent, 0.6);
    const popupBackgroundColor = props.popupBackgroundColor || '#0c0a20';
    const configuredPopupBorderColor = props.popupBorderColor || baseAccent;
    const configuredPopupGlowColor = props.popupGlowColor || baseAccent;
    const popupBorderColor = configuredPopupBorderColor === baseAccent ? rewardAccent : configuredPopupBorderColor;
    const popupGlowColor = configuredPopupGlowColor === baseAccent ? rewardAccent : configuredPopupGlowColor;
    const popupShineColor = props.popupShineColor || '#ffffff';
    const popupGlowStrong = withOpacity(popupGlowColor, 0.6);
    container.style.setProperty('--reward-accent', rewardAccent);
    container.style.setProperty('--reward-accent-light', rewardAccentLight);
    container.style.setProperty('--reward-accent-alpha', rewardAccentAlpha);
    container.style.setProperty('--reward-accent-strong', rewardAccentStrong);
    container.style.setProperty('--popup-background-color', withOpacity(popupBackgroundColor, 0.88));
    container.style.setProperty('--popup-border-color', popupBorderColor);
    container.style.setProperty('--popup-glow-alpha', withOpacity(popupGlowColor, 0.35));
    container.style.setProperty('--popup-glow-strong', popupGlowStrong);
    container.style.setProperty('--popup-shine-color-alpha', withOpacity(popupShineColor, 0.25));
    rewardNameEl.textContent = selectedItem.label || 'Mystery Reward';
    if (rewardSubtitleEl) {
        if (selectedItem.subtitle) {
            rewardSubtitleEl.textContent = selectedItem.subtitle;
            rewardSubtitleEl.style.display = 'block';
        } else {
            rewardSubtitleEl.textContent = '';
            rewardSubtitleEl.style.display = 'none';
        }
    }
    if (rewardValueEl) {
        if (selectedItem.value) {
            rewardValueEl.textContent = selectedItem.value;
            rewardValueEl.style.display = 'block';
        } else {
            rewardValueEl.textContent = '';
            rewardValueEl.style.display = 'none';
        }
    }
    const resolvedImage = resolveImageUrl(selectedItem);
    if (resolvedImage) {
        rewardImageEl.src = resolvedImage;
        rewardImageEl.style.display = 'block';
        rewardImageFallback.style.display = 'none';
    } else {
        rewardImageEl.removeAttribute('src');
        rewardImageEl.style.display = 'none';
        rewardImageFallback.style.display = 'flex';
        rewardImageFallback.textContent = (selectedItem.label || '?').charAt(0).toUpperCase();
    }
    rewardImageWrapper.style.background = `linear-gradient(145deg, ${rewardAccentLight}, ${rewardAccent})`;
    rewardImageWrapper.style.boxShadow = `0 0 40px ${rewardAccentStrong}`;
    if (rewardGlow) {
        rewardGlow.style.background = `radial-gradient(circle, ${withOpacity(popupGlowColor, 0.35)} 0%, transparent 70%)`;
    }
    if (!showGiftBox && !showRewardPopup && !showItemContent) {
        acknowledge();
        complete();
        return;
    }
    const revealDelay = props.revealDelayMs ?? 2200;
    const holdDuration = props.revealHoldMs ?? 5200;
    const exitDuration = props.exitDurationMs ?? 1200;
    const overlayLifetime = revealDelay + holdDuration + exitDuration;
    container.style.setProperty('--exit-duration', `${exitDuration}ms`);
    // Commit the initial style in the existing overlay, no document or visibility wait.
    void container.offsetWidth;
    container.classList.add('msgg-entered', 'msgg-charge');
    const createParticles = () => {
        particlesContainer.innerHTML = '';
        const palette = [rewardAccent, rewardAccentLight, glowSoft, baseGlow];
        const count = 42;
        for (let i = 0; i < count; i += 1) {
            const particle = document.createElement('span');
            particle.className = 'particle';
            const angle = (Math.PI * 2 * i) / count;
            const distance = 160 + Math.random() * 160;
            const tx = Math.cos(angle) * distance;
            const ty = Math.sin(angle) * distance;
            particle.style.setProperty('--tx', `${tx}px`);
            particle.style.setProperty('--ty', `${ty}px`);
            const color = palette[Math.floor(Math.random() * palette.length)];
            particle.style.background = color;
            particle.style.boxShadow = `0 0 18px ${withOpacity(color, 0.6)}`;
            particle.style.left = '50%';
            particle.style.top = '35%';
            particlesContainer.appendChild(particle);
        }
    };
    const openingDuration = 1200;
    const shakeLead = 480;
    const openingStart = Math.max(0, revealDelay - openingDuration);
    const shakeStart = Math.max(0, openingStart - shakeLead);
    const flashStart = openingStart + 600;
    const flashEnd = flashStart + 600;
    const openedTime = openingStart + 840;
    if (showGiftBox) {
        queue(shakeStart, () => lootboxEl.classList.add('shake'));
        queue(openingStart, () => {
            lootboxEl.classList.remove('shake');
            lootboxEl.classList.add('opening');
            createParticles();
        });
        queue(flashStart, () => flashOverlay.classList.add('flash'));
        queue(flashEnd, () => flashOverlay.classList.remove('flash'));
        queue(openedTime, () => lootboxEl.classList.add('opened'));
    }
    queue(revealDelay, () => {
        container.classList.add('msgg-open');
        lootboxEl.classList.add('opened');
        rewardDisplay.classList.add('show');
        rewardCard.classList.add('active');
        rewardCard.style.borderColor = popupBorderColor;
        rewardCard.style.boxShadow = `0 32px 75px rgba(0,0,0,0.55), 0 0 65px ${popupGlowStrong}, inset 0 0 35px rgba(255,255,255,0.08)`;
        acknowledge();
    });
    queue(revealDelay + holdDuration, () => {
        container.classList.add('msgg-finale');
    });
    queue(overlayLifetime, complete);
}
