import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Capacitor } from '@capacitor/core'
import StoreProductIcon from '../components/StoreProductModal/StoreProductIcon'
import { formatEyeoleans } from '../economy/eyeoleans'
import type { EyeoleanTransaction } from '../store/profilesSlice'
import {
  getBetrayalsProduct,
  type BetrayalsPermanentProductKey,
  type BetrayalsProductKey,
} from './commerce/catalog'
import { useBetrayalsCommerce } from './commerce/useBetrayalsCommerce'
import {
  betrayalsStoreSectionForProduct,
  type BetrayalsStoreFocus,
  type BetrayalsStoreSection,
} from './betrayalsNavigation'
import { translateBetrayalsCommerceFeedback } from './localization/commerceText'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import FeatureDetailsDialog from './BetrayalsStoreFeatureDetails'
import BetrayalsWallet from './BetrayalsWallet'
import './BetrayalsStore.css'

export type { BetrayalsStoreSection } from './betrayalsNavigation'

export interface BetrayalsShieldOffer {
  available: boolean
  reason?: string
  price: number
  active: boolean
}

export interface BetrayalsStoreProps {
  profileId?: string
  profileName?: string
  balance?: number
  transactions?: readonly EyeoleanTransaction[]
  onOpenProfile?: () => void
  onOpenLooks?: () => void
  onOpenLegal?: () => void
  shield?: BetrayalsShieldOffer
  onBuyShield?: () => void | Promise<void>
  focusProduct?: BetrayalsStoreFocus
  initialSection?: BetrayalsStoreSection
  section?: BetrayalsStoreSection
  onSectionChange?: (section: BetrayalsStoreSection) => void
}

const STORE_TABS = [
  { section: 'home', label: 'Featured', icon: 'publicMode', tone: 'featured' },
  { section: 'vip', label: 'VIP', icon: 'vip', tone: 'vip' },
  { section: 'features', label: 'Feature unlocks', icon: 'dramaMode', tone: 'features' },
  { section: 'items', label: 'Season items', icon: 'survivalMode', tone: 'season' },
] as const

const featureMarks = {
  myPulse: { tone: 'pulse', icon: 'publicMode' },
  realityMode: { tone: 'reality', icon: 'dramaMode' },
  dramaMode: { tone: 'reality', icon: 'dramaMode' },
  publicMode: { tone: 'featured', icon: 'publicMode' },
  noAds: { tone: 'noAds', icon: 'noAds' },
} as const

type MarketFeature = keyof typeof featureMarks

const publicMode = {
  title: 'Public Mode',
  description: 'Let the audience award a Public Shield before the Round Table.',
} as const

function getFeatureCopy(key: MarketFeature) {
  return key === 'publicMode' ? publicMode : getBetrayalsProduct(key)
}

type MarketMarkTone =
  | 'featured'
  | 'vip'
  | 'features'
  | 'season'
  | 'wallet'
  | 'wardrobe'
  | 'pulse'
  | 'reality'
  | 'noAds'

function MarketMark({
  tone,
  className,
  children,
}: {
  tone: MarketMarkTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={['betrayals-market__mark', `betrayals-market__mark--${tone}`, className]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      {children}
    </span>
  )
}

function WalletMark() {
  return (
    <svg viewBox="0 0 48 48" fill="none" focusable="false">
      <circle cx="24" cy="24" r="17" />
      <circle cx="24" cy="24" r="12.5" />
      <path d="m24 15 8 9-8 9-8-9 8-9Z" />
      <circle cx="24" cy="24" r="2" />
    </svg>
  )
}

function WardrobeMark() {
  return (
    <svg viewBox="0 0 48 48" fill="none" focusable="false">
      <path d="M23.5 10a4.5 4.5 0 1 1 4.5 4.5V17l13 8.5H7L20 17v-2.5" />
      <path d="m11 27 2.5 14h21L37 27M17 27l1.3 14m12.4-14-1.4 14" />
    </svg>
  )
}

export default function BetrayalsStore({
  profileId,
  profileName,
  balance = 0,
  transactions,
  onOpenProfile,
  onOpenLooks,
  onOpenLegal,
  shield,
  onBuyShield,
  focusProduct,
  initialSection,
  section,
  onSectionChange,
}: BetrayalsStoreProps) {
  const commerce = useBetrayalsCommerce()
  const { t } = useBetrayalsLanguage()
  const container = useRef<HTMLDivElement>(null)
  const previousSection = useRef(
    section ?? initialSection ?? betrayalsStoreSectionForProduct(focusProduct)
  )
  const [localSection, setLocalSection] = useState<BetrayalsStoreSection>(
    () => initialSection ?? betrayalsStoreSectionForProduct(focusProduct)
  )
  const [handledFocus, setHandledFocus] = useState(focusProduct)
  const [walletTopUp, setWalletTopUp] = useState(() => Boolean(focusProduct?.startsWith('eyeros')))
  const [featureOpen, setFeatureOpen] = useState<MarketFeature>()
  const [buyingShield, setBuyingShield] = useState(false)
  const [shieldError, setShieldError] = useState<string | null>(null)
  const activeSection = section ?? localSection
  const vip = getBetrayalsProduct('vip')
  const busy = commerce.purchasing !== null
  const openedFeature = featureOpen && getFeatureCopy(featureOpen)

  // A contextual offer is an entry request. Keeping that request in props must
  // not reopen it after the player deliberately goes Back or opens Wallet.
  if (handledFocus !== focusProduct) {
    setHandledFocus(focusProduct)
    setFeatureOpen(undefined)
    setWalletTopUp(Boolean(focusProduct?.startsWith('eyeros')))
    if (focusProduct) setLocalSection(betrayalsStoreSectionForProduct(focusProduct))
  }

  useEffect(() => {
    const sectionChanged = previousSection.current !== activeSection
    previousSection.current = activeSection
    const heading = container.current?.querySelector<HTMLElement>('h3')
    if (sectionChanged && heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
    const dialog = container.current?.closest('dialog')
    if (dialog) dialog.scrollTo?.({ top: 0, behavior: 'instant' })
    else {
      const page = container.current?.closest('main') ?? container.current
      page?.scrollIntoView?.({ block: 'start', behavior: 'instant' })
    }
    if (!focusProduct) return
    const reducedMotion =
      document.body.classList.contains('reduce-motion') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const focused = container.current?.querySelector<HTMLElement>(
      `[data-product="${focusProduct}"]`
    )
    focused?.querySelector<HTMLButtonElement>('.betrayals-market__feature-preview')?.focus({
      preventScroll: true,
    })
    focused?.scrollIntoView?.({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })
  }, [focusProduct, activeSection])

  function openSection(next: BetrayalsStoreSection) {
    setWalletTopUp(false)
    setFeatureOpen(undefined)
    setShieldError(null)
    setLocalSection(next)
    onSectionChange?.(next)
  }

  function price(key: BetrayalsProductKey) {
    return (
      commerce.products[key]?.price ??
      (commerce.loading
        ? t('Checking price…')
        : Capacitor.isNativePlatform()
          ? t('Currently unavailable')
          : t('Available in the app'))
    )
  }

  function buyButton(key: BetrayalsPermanentProductKey) {
    const product = getBetrayalsProduct(key)
    const owned = commerce[key]
    const title = t(product.title)
    const offeredPrice = price(key)
    return (
      <button
        type="button"
        className={`betrayals-market__buy${owned ? ' is-owned' : ''}`}
        disabled={busy || owned || !commerce.products[key] || !commerce.billingAvailable}
        onClick={() => {
          void commerce.purchase(key, profileId)
        }}
        aria-label={
          owned
            ? t('{title} owned', { title })
            : t('{title} — {price}', { title, price: offeredPrice })
        }
      >
        {owned
          ? commerce.vip && key !== 'vip'
            ? t('Included with VIP')
            : t('Owned')
          : commerce.purchasing === key
            ? t('Opening checkout…')
            : offeredPrice}
      </button>
    )
  }

  function vipFeatureButton() {
    return (
      <button type="button" className="betrayals-market__buy" onClick={() => openSection('vip')}>
        {t('Explore VIP')}
      </button>
    )
  }

  function looksLink() {
    return (
      onOpenLooks && (
        <button type="button" className="betrayals-market__looks" onClick={onOpenLooks}>
          <MarketMark tone="wardrobe" className="betrayals-market__looks-mark">
            <WardrobeMark />
          </MarketMark>
          <span>
            <strong>{t('The changing room')}</strong>
            <small>
              {commerce.paidLooks
                ? t('Your VIP look collection')
                : t('Browse free looks and Eyeros unlocks')}
            </small>
          </span>
          <span aria-hidden="true">›</span>
        </button>
      )
    )
  }

  async function buyShield() {
    if (!shield?.available || !onBuyShield || buyingShield) return
    setBuyingShield(true)
    setShieldError(null)
    try {
      await onBuyShield()
    } catch (error) {
      setShieldError(
        error instanceof Error ? error.message : t('The shield could not be purchased.')
      )
    } finally {
      setBuyingShield(false)
    }
  }

  const feedback = (activeSection === 'items' && shieldError) || commerce.error || commerce.notice

  return (
    <div className="betrayals-market" data-store-section={activeSection} ref={container}>
      {activeSection !== 'wallet' && (
        <nav className="betrayals-market__tabs" aria-label={t('Store categories')}>
          {STORE_TABS.map((tab) => (
            <button
              type="button"
              key={tab.section}
              aria-pressed={activeSection === tab.section}
              className={activeSection === tab.section ? 'is-active' : undefined}
              onClick={() => openSection(tab.section)}
            >
              <MarketMark tone={tab.tone} className="betrayals-market__tab-mark">
                <StoreProductIcon name={tab.icon} />
              </MarketMark>
              <span>{t(tab.label)}</span>
            </button>
          ))}
        </nav>
      )}
      {activeSection === 'home' && (
        <section className="betrayals-market__hub" aria-label={t('Store overview')}>
          <div className="betrayals-market__heading">
            <span className="betrayals-market__eyebrow">{t('The castle collection')}</span>
            <h3>{t('Make it yours')}</h3>
            <p>{t('Choose an experience, prepare for the night or find your next look.')}</p>
          </div>
          <button
            type="button"
            className="betrayals-market__wallet-entry"
            aria-label={t('Open wallet, {balance} Eyeros', { balance: formatEyeoleans(balance) })}
            onClick={() => openSection('wallet')}
          >
            <MarketMark tone="wallet" className="betrayals-market__wallet-mark">
              <WalletMark />
            </MarketMark>
            <span>
              <strong>{t('Wallet')}</strong>
              <small>{t('Balance & top-ups')}</small>
            </span>
            <span className="betrayals-market__wallet-total">
              {formatEyeoleans(balance)}
              <small>{t('Eyeros')}</small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
          <article className="betrayals-market__vip-preview">
            <MarketMark tone="vip" className="betrayals-market__vip-mark">
              <StoreProductIcon name="vip" />
            </MarketMark>
            <div>
              <span className="betrayals-market__eyebrow">
                {commerce.vip ? t('VIP active') : t('One permanent unlock')}
              </span>
              <h3>
                {t('Betrayals')} <em>VIP</em>
              </h3>
              <p>
                {t('Full profiles, premium challenges, paid looks and an uninterrupted season.')}
              </p>
            </div>
            <button
              type="button"
              className="betrayals-market__explore"
              onClick={() => openSection('vip')}
            >
              {commerce.vip ? t('View VIP benefits') : t('Explore VIP')}{' '}
              <span aria-hidden="true">›</span>
            </button>
          </article>
          {looksLink()}
        </section>
      )}

      {activeSection === 'vip' && (
        <>
          <article className="betrayals-market__vip" data-product="vip">
            <div className="betrayals-market__vip-top">
              <MarketMark tone="vip" className="betrayals-market__vip-mark">
                <StoreProductIcon name="vip" />
              </MarketMark>
              <span className="betrayals-market__eyebrow">
                {t('One-time purchase · Permanent access')}
              </span>
              <h3>
                {t('Betrayals')} <em>VIP</em>
              </h3>
              <p>{t('Make the castle your own.')}</p>
            </div>
            <ul>
              {vip.benefits.map((benefit) => (
                <li key={benefit}>{t(benefit)}</li>
              ))}
            </ul>
            {buyButton('vip')}
            {commerce.vipUpgradeAvailable && (
              <small>{t('Your standalone purchases reduce this VIP price.')}</small>
            )}
            <small>{t('Eyeros packs and Night Shields are purchased separately.')}</small>
          </article>
          <button
            type="button"
            className="betrayals-market__text-link"
            onClick={() => openSection('features')}
          >
            {t('Explore individual unlocks')} <span aria-hidden="true">›</span>
          </button>
        </>
      )}

      {activeSection === 'features' && (
        <>
          <section className="betrayals-market__section" aria-labelledby="betrayals-market-unlocks">
            <div className="betrayals-market__heading">
              <span className="betrayals-market__eyebrow">{t('Choose your experience')}</span>
              <h3 id="betrayals-market-unlocks">{t('Feature unlocks')}</h3>
              <p>{t('Unlock features individually or get them together with VIP.')}</p>
            </div>
            {(Object.keys(featureMarks) as MarketFeature[]).map((key) => {
              const product = getFeatureCopy(key)
              return (
                <article
                  className={`betrayals-market__unlock${focusProduct === key ? ' is-targeted' : ''}`}
                  data-product={key}
                  key={key}
                >
                  <button
                    type="button"
                    className="betrayals-market__feature-preview"
                    aria-haspopup="dialog"
                    aria-label={t('Explore {feature}', { feature: t(product.title) })}
                    onClick={() => setFeatureOpen(key)}
                  >
                    <MarketMark
                      tone={featureMarks[key].tone}
                      className="betrayals-market__product-mark"
                    >
                      <StoreProductIcon name={featureMarks[key].icon} />
                    </MarketMark>
                    <span className="betrayals-market__feature-copy">
                      <strong>{t(product.title)}</strong>
                      <span>{t(product.description)}</span>
                      <small>
                        {key === 'publicMode'
                          ? t('Exclusive to VIP')
                          : t('Permanent unlock · Included with VIP')}
                      </small>
                    </span>
                    <span className="betrayals-market__feature-arrow" aria-hidden="true">
                      ›
                    </span>
                  </button>
                  {key === 'publicMode'
                    ? commerce.vip
                      ? null
                      : vipFeatureButton()
                    : buyButton(key)}
                </article>
              )
            })}
            <button
              type="button"
              className="betrayals-market__text-link"
              onClick={() => openSection('vip')}
            >
              {t('See everything included with VIP')} <span aria-hidden="true">›</span>
            </button>
          </section>
        </>
      )}

      {activeSection === 'items' && (
        <>
          <section className="betrayals-market__section" aria-labelledby="betrayals-market-spend">
            <div className="betrayals-market__heading">
              <span className="betrayals-market__eyebrow">{t('For your season')}</span>
              <h3 id="betrayals-market-spend">{t('Season items')}</h3>
              <p>{t('Use earned or purchased Eyeros for eligible items.')}</p>
            </div>
            <button
              type="button"
              className="betrayals-market__balance-link"
              onClick={() => openSection('wallet')}
            >
              <span>{t('Wallet')}</span>
              <strong>◈ {t('{balance} Eyeros', { balance: formatEyeoleans(balance) })}</strong>
              <span aria-hidden="true">›</span>
            </button>
            <article className="betrayals-market__shield">
              <MarketMark tone="season" className="betrayals-market__product-mark">
                <StoreProductIcon name="survivalMode" />
              </MarketMark>
              <div>
                <h4>{t('Night Shield')}</h4>
                <p>
                  {t('Protect yourself from murder for one night. Banishment votes still count.')}
                </p>
                <small>
                  {t('Available with 6 or more guests alive, before tonight’s Conclave resolves.')}
                </small>
                {shield?.reason && <small>{t(shield.reason)}</small>}
                {!shield && (
                  <small>{t('Available during an eligible season, after banishment.')}</small>
                )}
              </div>
              <button
                type="button"
                className="betrayals-market__buy"
                disabled={!shield?.available || !onBuyShield || buyingShield || busy}
                onClick={() => {
                  void buyShield()
                }}
              >
                {shield?.active
                  ? t('Protected tonight')
                  : buyingShield
                    ? t('Saving shield…')
                    : shield
                      ? t('{balance} Eyeros', { balance: formatEyeoleans(shield.price) })
                      : t('Play a season')}
              </button>
            </article>
            {looksLink()}
          </section>
        </>
      )}

      {activeSection === 'wallet' && (
        <BetrayalsWallet
          key={handledFocus ?? 'wallet'}
          profileId={profileId}
          profileName={profileName}
          balance={balance}
          transactions={transactions}
          onOpenProfile={onOpenProfile}
          initialTopUp={walletTopUp}
          onBack={() => openSection('home')}
          backLabel="Back to store"
        />
      )}
      {activeSection === 'features' && featureOpen && openedFeature && (
        <FeatureDetailsDialog
          feature={featureOpen}
          title={openedFeature.title}
          description={openedFeature.description}
          icon={
            <MarketMark tone={featureMarks[featureOpen].tone}>
              <StoreProductIcon name={featureMarks[featureOpen].icon} />
            </MarketMark>
          }
          feedback={feedback}
          isError={Boolean(commerce.error)}
          onClose={() => setFeatureOpen(undefined)}
        >
          {featureOpen === 'publicMode' ? (
            commerce.vip ? (
              <small>{t('Included with VIP')}</small>
            ) : (
              vipFeatureButton()
            )
          ) : (
            buyButton(featureOpen)
          )}
        </FeatureDetailsDialog>
      )}
      {activeSection !== 'wallet' && feedback && !featureOpen && (
        <p
          className="betrayals-market__notice"
          role={commerce.error || shieldError ? 'alert' : 'status'}
        >
          {translateBetrayalsCommerceFeedback(feedback, t)}
        </p>
      )}
      <footer className="betrayals-market__footer">
        <details className="betrayals-market__support">
          <summary>{t('Purchases & support')}</summary>
          <div>
            <button
              type="button"
              disabled={commerce.loading || busy}
              onClick={() => {
                void commerce.restore(profileId)
              }}
            >
              {commerce.loading ? t('Checking purchases…') : t('Restore purchases')}
            </button>
            <p>
              {t(
                'Permanent unlocks restore with your Apple or Google account. Optional rewarded ads remain available with No Ads and VIP.'
              )}
            </p>
            {onOpenLegal && (
              <button type="button" onClick={onOpenLegal}>
                {t('Advertising privacy')}
              </button>
            )}
            <div className="betrayals-market__legal-links">
              <a
                href={`${import.meta.env.BASE_URL}legal/privacy-policy.html`}
                target="_blank"
                rel="noreferrer"
              >
                {t('Privacy policy')}
              </a>
              <a
                href={`${import.meta.env.BASE_URL}legal/terms-of-use.html`}
                target="_blank"
                rel="noreferrer"
              >
                {t('Terms of use')}
              </a>
            </div>
          </div>
        </details>
      </footer>
    </div>
  )
}
