import { useBetrayalsProfileText } from '../../betrayals/localization/profileBg'
import { useState, useEffect, useLayoutEffect, useRef, useCallback, type ChangeEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAppSelector, useAppDispatch } from '../../store/hooks'
import {
  selectAllProfiles,
  selectActiveProfileId,
  selectIsGuest,
  createProfile,
  selectActiveProfile,
  deleteProfile,
  enterGuestMode,
  MAX_PROFILES,
  archiveKeyForProfile,
  type StoredProfile,
  type ProfileBio,
} from '../../store/profilesSlice'
import { resetGame, hydrateGame } from '../../store/gameSlice'
import { hydrateFinale } from '../../store/finaleSlice'
import { hydrateSocial } from '../../social/socialSlice'
import { hydratePublicOpinion } from '../../publicOpinion/publicOpinionSlice'
import { hydrateChallenge } from '../../store/challengeSlice'
import { clearSeasonArchives, loadSeasonArchives } from '../../store/archivePersistence'
import {
  clearProfileSaveStorage,
  flushSavePersistence,
  loadSavedRunProfile,
} from '../../store/saveStatePersistence'
import { getPlayableLastRun } from '../../modes/seasonRulesets'
import { withRunAutosaveSuspended } from '../../store/runAutosaveGate'
import { persistCurrentRunSnapshot } from '../../store/store'
import ConfirmExitModal from '../../components/ConfirmExitModal/ConfirmExitModal'
import GameBackButton from '../../components/ui/GameBackButton/GameBackButton'
import { resizeAndCompressImage } from '../../utils/imageUtils'
import { imageIdToDataUrl, saveImage } from '../../utils/imageDb'
import { pruneProfilePhotos } from '../../utils/imageDb'
import { savedProfilePhotoIds } from '../../appearance/profilePhotos'
import ProfileSeasonStatus from '../../components/ProfileSeasonStatus/ProfileSeasonStatus'
import { IS_BETRAYALS_EDITION } from '../../betrayals/betrayalsAppearance'
import { betrayalsProfileReturnPath } from '../../betrayals/betrayalsNavigation'
import ProfileOptionalDetails from '../../components/ProfileOptionalDetails/ProfileOptionalDetails'
import ProfileEmailFields from '../../components/ProfileEmailFields/ProfileEmailFields'
import {
  createProfileDraftIdentity,
  useProfileEmailForm,
} from '../../components/ProfileEmailFields/useProfileEmailForm'
import { normalizeProfileBio } from '../../components/ProfileOptionalDetails/profileBio'
import ProfilePhotoPreview from '../../components/ProfilePhotoPreview/ProfilePhotoPreview'
import AppearanceCarousel from '../../appearance/AppearanceCarousel'
import { warmSelectedAppearance } from '../../appearance/preloadAppearance'
import { getAppearanceLook, SELECTABLE_LOOKS } from '../../appearance/catalog'
import { hasAppearanceLookAccess } from '../../appearance/lookAccess'
import { selectIsVipActive } from '../../store/vipSlice'
import { useBetrayalsCommerce } from '../../betrayals/commerce/useBetrayalsCommerce'
import { gameWithInitialProfileAppearance } from '../../appearance/initialSeasonAppearance'
import { isPlayerSignInConfigured } from '../../services/backend/config'
import {
  getCurrentPlayerAccount,
  observePlayerAccount,
  type PlayerAccount,
} from '../../services/backend/playerSignIn'
import {
  getAccountProfileSyncStatus,
  subscribeAccountProfileSync,
} from '../../services/backend/playerAccountProfiles'
import './ProfilePicker.css'

const PROFILE_SEX_OPTIONS = ['Male', 'Female', 'Other', 'Prefer not to say'] as const

const SAFE_PREVIEW_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

function isSafePreviewFile(file: File | Blob) {
  return SAFE_PREVIEW_MIME_TYPES.has(file.type)
}

/**
 * ProfilePicker — allows the user to select, create, delete profiles or enter
 * guest mode. Profile changes are committed together with reset/hydration while
 * run autosave is suspended so state from one profile cannot be persisted into
 * another profile during the transition.
 */
export default function ProfilePicker() {
  const t = useBetrayalsProfileText()
  const navigate = useNavigate()
  const location = useLocation()
  const dispatch = useAppDispatch()
  const requestedReturnTo = (location.state as { from?: string } | null)?.from
  const manageOnly = (location.state as { manageOnly?: boolean } | null)?.manageOnly === true
  const returnTo = manageOnly
    ? '/profile/account'
    : requestedReturnTo === '/' || requestedReturnTo === '/profile'
      ? requestedReturnTo
      : IS_BETRAYALS_EDITION
        ? betrayalsProfileReturnPath(requestedReturnTo)
        : '/game'

  const profiles = useAppSelector(selectAllProfiles)
  const activeProfileId = useAppSelector(selectActiveProfileId)
  const isGuest = useAppSelector(selectIsGuest)
  const originalVip = useAppSelector(selectIsVipActive)
  const commerce = useBetrayalsCommerce(IS_BETRAYALS_EDITION)
  const isVip = IS_BETRAYALS_EDITION ? commerce.paidLooks : originalVip
  const autoSelectingSingle =
    (location.state as { autoSelectSingle?: boolean } | null)?.autoSelectSingle === true &&
    profiles.length === 1
  const autoSelectionStarted = useRef(false)
  const [playerAccount, setPlayerAccount] = useState<PlayerAccount | null>(null)
  const [accountKnown, setAccountKnown] = useState(false)
  const [accountSyncStatus, setAccountSyncStatus] = useState(getAccountProfileSyncStatus())

  const isGameActive = useAppSelector(
    (s) =>
      !IS_BETRAYALS_EDITION &&
      (s.game.status === 'active' ||
        s.game.week > 1 ||
        (s.game.phase !== 'season_start' && s.game.phase !== 'week_start'))
  )
  const hasGuestRunProgress = useAppSelector(
    (s) =>
      s.game.mode === 'survival' ||
      s.game.week > 1 ||
      (s.game.phase !== 'season_start' && s.game.phase !== 'week_start') ||
      Boolean(s.game.runId) ||
      Boolean(s.game.pendingEviction) ||
      Boolean(s.game.seasonFinale)
  )

  const [photoCache, setPhotoCache] = useState<Record<string, string>>({})

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newName, setNewName] = useState('')
  const [createStep, setCreateStep] = useState<'look' | 'details'>('look')
  const [newLookId, setNewLookId] = useState(SELECTABLE_LOOKS[0]?.id ?? '')
  const creatingRef = useRef(false)
  const [newAge, setNewAge] = useState('')
  const [newSex, setNewSex] = useState('')
  const [newBio, setNewBio] = useState<ProfileBio>({})
  const [draftIdentity, setDraftIdentity] = useState(createProfileDraftIdentity)
  const [savingProfile, setSavingProfile] = useState(false)
  const emailForm = useProfileEmailForm(null)
  const mounted = useRef(false)
  const currentProfileId = useRef(activeProfileId)
  useLayoutEffect(() => {
    mounted.current = true
    currentProfileId.current = activeProfileId
    return () => {
      mounted.current = false
    }
  }, [activeProfileId])
  const [newPhotoPreview, setNewPhotoPreview] = useState<string | null>(null)
  const [newPhotoBlob, setNewPhotoBlob] = useState<Blob | null>(null)
  const [processingPhoto, setProcessingPhoto] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewUrlRef = useRef<string | null>(null)

  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null)
  const [pendingGuest, setPendingGuest] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [pendingHome, setPendingHome] = useState(false)
  const [pendingResumeId, setPendingResumeId] = useState<string | null>(null)

  const atLimit = profiles.length >= MAX_PROFILES
  const waitingForAccountSync = Boolean(playerAccount && accountSyncStatus !== 'synced')
  const parsedNewAge = Number(newAge)
  const canCreateProfile =
    Boolean(newName.trim()) &&
    Boolean(newAge.trim()) &&
    Number.isInteger(parsedNewAge) &&
    parsedNewAge >= 0 &&
    parsedNewAge <= 120 &&
    PROFILE_SEX_OPTIONS.includes(newSex as (typeof PROFILE_SEX_OPTIONS)[number])

  useEffect(() => {
    if (!isPlayerSignInConfigured()) {
      setAccountKnown(true)
      return
    }
    let stopped = false
    let unsubscribe: (() => void) | undefined
    void observePlayerAccount((account) => {
      if (!stopped) {
        setPlayerAccount(account)
        if (account) setAccountKnown(true)
      }
    })
      .then(async (stop) => {
        if (stopped) {
          stop()
          return
        }
        unsubscribe = stop
        const account = await getCurrentPlayerAccount()
        if (!stopped) {
          setPlayerAccount(account)
          setAccountKnown(true)
        }
      })
      .catch(() => {
        if (!stopped) setAccountKnown(true)
      })
    return () => {
      stopped = true
      unsubscribe?.()
    }
  }, [])

  useEffect(
    () => subscribeAccountProfileSync(() => setAccountSyncStatus(getAccountProfileSyncStatus())),
    []
  )

  useEffect(() => {
    const openCreate = (location.state as { openCreate?: boolean } | null)?.openCreate === true
    if (!openCreate || !accountKnown || atLimit || waitingForAccountSync) return
    navigate('/profile/dressing-room', {
      replace: true,
      state: {
        from: IS_BETRAYALS_EDITION ? returnTo : '/',
        createProfile: true,
        adoptGuestRun: !IS_BETRAYALS_EDITION && isGuest && hasGuestRunProgress,
        ...(playerAccount && { playerAccountId: playerAccount.id }),
        ...(manageOnly && { fromPlayerAccount: true }),
      },
    })
  }, [
    accountKnown,
    atLimit,
    hasGuestRunProgress,
    isGuest,
    location.state,
    manageOnly,
    navigate,
    playerAccount,
    returnTo,
    waitingForAccountSync,
  ])

  useEffect(() => {
    async function loadPhotos() {
      const entries: Record<string, string> = {}
      for (const p of profiles) {
        if (p.photoId && !photoCache[p.id]) {
          const url = await imageIdToDataUrl(p.photoId)
          if (url) entries[p.id] = url
        }
      }
      if (Object.keys(entries).length > 0) {
        setPhotoCache((prev) => ({ ...prev, ...entries }))
      }
    }
    loadPhotos()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles])

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    }
  }, [])

  const commitSwitch = useCallback(
    (id: string) => {
      if (IS_BETRAYALS_EDITION) {
        withRunAutosaveSuspended(() => dispatch(selectActiveProfile(id)))
        navigate('/profile', { replace: true, state: { from: returnTo } })
        return
      }
      // Inspect the target profile before changing activeProfileId. This closes a
      // window where visibility autosave could otherwise write the old profile's
      // in-memory game under the newly selected profile ID.
      const snapshot = getPlayableLastRun(loadSavedRunProfile(id))
      if (snapshot?.profileId === id) {
        setPendingResumeId(id)
        return
      }

      const archives = loadSeasonArchives(archiveKeyForProfile(id)) ?? []
      withRunAutosaveSuspended(() => {
        dispatch(selectActiveProfile(id))
        dispatch(resetGame(archives))
      })
      navigate('/profile', { replace: true, state: { from: returnTo } })
    },
    [dispatch, navigate, returnTo]
  )

  const handleSelectProfile = useCallback(
    (id: string) => {
      if (id === activeProfileId && !isGuest) {
        navigate('/profile', { replace: true, state: { from: returnTo } })
        return
      }
      if (isGameActive) {
        setPendingSwitchId(id)
      } else {
        commitSwitch(id)
      }
    },
    [activeProfileId, isGuest, navigate, returnTo, isGameActive, commitSwitch]
  )

  useEffect(() => {
    if (autoSelectingSingle && !autoSelectionStarted.current) {
      autoSelectionStarted.current = true
      handleSelectProfile(profiles[0].id)
    }
  }, [autoSelectingSingle, handleSelectProfile, profiles])

  function commitResume(id: string) {
    const snapshot = getPlayableLastRun(loadSavedRunProfile(id))
    if (!snapshot || snapshot.profileId !== id) {
      commitWithoutResume(id)
      return
    }

    try {
      const resumedGame = gameWithInitialProfileAppearance(
        snapshot,
        profiles.find((profile) => profile.id === id)
      )
      withRunAutosaveSuspended(() => {
        dispatch(selectActiveProfile(id))
        dispatch(hydrateGame(resumedGame))
        dispatch(hydrateFinale(snapshot.finale))
        dispatch(hydrateSocial(snapshot.social))
        if (snapshot.publicOpinion) dispatch(hydratePublicOpinion(snapshot.publicOpinion))
        if (snapshot.challenge) dispatch(hydrateChallenge(snapshot.challenge))
      })
      if (resumedGame !== snapshot.game) persistCurrentRunSnapshot()
      navigate('/game', { replace: true })
    } catch {
      // Preserve the durable save if hydration fails. The player can still
      // recover it later instead of a transient UI failure deleting progress.
      commitWithoutResume(id)
    }
  }

  function commitWithoutResume(id: string) {
    const archives = loadSeasonArchives(archiveKeyForProfile(id)) ?? []
    withRunAutosaveSuspended(() => {
      dispatch(selectActiveProfile(id))
      dispatch(resetGame(archives))
    })
    navigate('/profile', { replace: true, state: { from: returnTo } })
  }

  function handleGuestMode() {
    if (isGameActive) {
      setPendingGuest(true)
    } else {
      commitGuest()
    }
  }

  function handleHome() {
    if (manageOnly) {
      navigate('/profile/account', { replace: true })
      return
    }
    if (returnTo === '/profile') {
      navigate('/profile', { replace: true })
      return
    }
    if (returnTo === '/game') {
      navigate('/game', { replace: true })
      return
    }
    if (isGameActive) {
      setPendingHome(true)
      return
    }
    navigate(returnTo, { replace: true })
  }

  function commitHome() {
    dispatch(resetGame())
    setPendingHome(false)
    navigate(returnTo, { replace: true })
  }

  function commitGuest() {
    withRunAutosaveSuspended(() => {
      dispatch(enterGuestMode())
      dispatch(resetGame([]))
    })
    navigate('/game', { replace: true })
  }

  async function handleCreate() {
    if (
      !canCreateProfile ||
      atLimit ||
      waitingForAccountSync ||
      creatingRef.current ||
      !emailForm.validate()
    )
      return
    const selectedLook = getAppearanceLook(newLookId, 1)
    if (!selectedLook?.selectable || !hasAppearanceLookAccess(selectedLook.id, null, isVip)) return
    creatingRef.current = true
    setSavingProfile(true)
    const profileIdAtSave = activeProfileId
    const canCommit = () => mounted.current && currentProfileId.current === profileIdAtSave
    try {
      const parsedAge = parsedNewAge
      let photoId: string | undefined
      if (newPhotoBlob) {
        const randomPart = (() => {
          try {
            return crypto.randomUUID()
          } catch {
            return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
          }
        })()
        photoId = `profile-photo-${randomPart}`
        try {
          await saveImage(photoId, newPhotoBlob)
        } catch (err) {
          console.error('Failed to save new profile photo to IndexedDB', err)
          photoId = undefined
        }
      }
      const adoptGuestRun = isGuest && hasGuestRunProgress
      const profileDetails = {
        id: draftIdentity.id,
        name: newName.trim(),
        avatar: '👤',
        photoId,
        bio: normalizeProfileBio({ ...newBio, age: String(parsedAge), sex: newSex }),
        appearanceSelection: {
          kind: 'catalog' as const,
          lookId: selectedLook.id,
          revision: selectedLook.revision,
        },
      }
      const accountProfileDetails = playerAccount
        ? { ...profileDetails, playerAccountId: playerAccount.id }
        : profileDetails
      if (
        !canCommit() ||
        !(await emailForm.save({ ...profileDetails, createdAt: draftIdentity.createdAt }))
      )
        return
      if (!canCommit()) return
      if (adoptGuestRun) {
        withRunAutosaveSuspended(() => dispatch(createProfile(accountProfileDetails)))
        // Capture the guest run after its first selected look has been applied.
        persistCurrentRunSnapshot()
        await flushSavePersistence()
        if (!mounted.current) return
      } else {
        withRunAutosaveSuspended(() => {
          dispatch(createProfile(accountProfileDetails))
          dispatch(resetGame([]))
        })
      }
      void warmSelectedAppearance(profileDetails.appearanceSelection)
      setShowCreateForm(false)
      setCreateStep('look')
      setNewName('')
      setNewAge('')
      setNewSex('')
      setNewBio({})
      emailForm.reset()
      setDraftIdentity(createProfileDraftIdentity())
      clearNewPhoto()
      navigate(manageOnly ? '/profile/account' : adoptGuestRun ? '/game' : '/profile', {
        replace: true,
        state: { from: returnTo },
      })
    } finally {
      creatingRef.current = false
      if (mounted.current) setSavingProfile(false)
    }
  }

  function clearNewPhoto() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setNewPhotoPreview(null)
    setNewPhotoBlob(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function cancelCreate() {
    setShowCreateForm(false)
    setCreateStep('look')
    setNewLookId(SELECTABLE_LOOKS[0]?.id ?? '')
    setNewName('')
    setNewAge('')
    setNewSex('')
    setNewBio({})
    emailForm.reset()
    setDraftIdentity(createProfileDraftIdentity())
    clearNewPhoto()
  }

  async function handleNewPhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    if (!isSafePreviewFile(file)) {
      clearNewPhoto()
      return
    }

    setProcessingPhoto(true)
    try {
      const blob = await resizeAndCompressImage(file)
      if (!isSafePreviewFile(blob)) {
        clearNewPhoto()
        return
      }
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
      const url = URL.createObjectURL(blob)
      previewUrlRef.current = url
      setNewPhotoBlob(blob)
      setNewPhotoPreview(url)
    } catch {
      clearNewPhoto()
      return
    } finally {
      setProcessingPhoto(false)
    }
  }

  function handleDeleteRequest(id: string) {
    setPendingDeleteId(id)
  }

  async function commitDelete(id: string) {
    const profile = profiles.find((p) => p.id === id)
    const photoIds = [
      ...savedProfilePhotoIds(id),
      ...(profile?.photoId ? [profile.photoId] : []),
      ...(profile?.contestantDefaults?.photoId ? [profile.contestantDefaults.photoId] : []),
    ]

    clearProfileSaveStorage(id)
    clearSeasonArchives(archiveKeyForProfile(id))
    if (!(await flushSavePersistence())) return
    await pruneProfilePhotos(id, [], photoIds)
    withRunAutosaveSuspended(() => {
      dispatch(deleteProfile(id))
      if (id === activeProfileId) {
        const next = profiles.find((entry) => entry.id !== id)
        dispatch(resetGame(next ? (loadSeasonArchives(archiveKeyForProfile(next.id)) ?? []) : []))
      }
    })
    setPendingDeleteId(null)
  }

  const deleteTarget = profiles.find((p) => p.id === pendingDeleteId)
  const switchTarget = profiles.find((p) => p.id === pendingSwitchId)

  function renderAvatar(p: StoredProfile) {
    return (
      <ProfilePhotoPreview
        className="profile-picker__avatar-img"
        photoUrl={photoCache[p.id]}
        appearance={p.appearanceSelection}
        alt={p.name}
      />
    )
  }

  return (
    <>
      <div
        className="placeholder-screen profile-picker"
        style={autoSelectingSingle ? { display: 'none' } : undefined}
      >
        <div className="profile-picker__topbar">
          <GameBackButton
            onClick={handleHome}
            disabled={savingProfile}
            label={
              manageOnly
                ? t('Back to account')
                : returnTo === '/profile'
                  ? t('Back to profile')
                  : returnTo === '/game'
                    ? t('Back to game')
                    : returnTo === '/wallet'
                      ? t('Back to wallet')
                      : returnTo.startsWith('/store')
                        ? t('Back to store')
                        : t('Back to home')
            }
          />
        </div>
        <h1 className="profile-picker__title">
          {manageOnly ? t('Manage profiles') : t('Profiles')}
        </h1>
        <p className="profile-picker__subtitle">
          {manageOnly ? t('Keep up to three profiles.') : t('Select a profile to play as')}
        </p>
        {!manageOnly && !showCreateForm && isPlayerSignInConfigured() && (
          <button
            type="button"
            className="game-button game-button--secondary"
            onClick={() => navigate('/profile/account', { state: { pickerFrom: returnTo } })}
          >
            {playerAccount ? t('Account') : t('Account sign-in')}
          </button>
        )}

        {profiles.length > 0 && (
          <div className="profile-picker__list">
            {profiles.map((p) => {
              const isActive = p.id === activeProfileId && !isGuest
              return (
                <div
                  key={p.id}
                  className={`profile-picker__card${isActive ? ' profile-picker__card--active' : ''}`}
                >
                  <div className="profile-picker__card-header">
                    {renderAvatar(p)}
                    <div className="profile-picker__info">
                      <div className="profile-picker__name">{p.name}</div>
                      <div className="profile-picker__meta">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    {isActive && <span className="profile-picker__badge">{t('Active')}</span>}
                    <div className="profile-picker__actions">
                      {!manageOnly && !isActive && (
                        <button
                          type="button"
                          className="profile-picker__btn profile-picker__btn--select"
                          onClick={() => handleSelectProfile(p.id)}
                        >
                          {t('Select')}
                        </button>
                      )}
                      {!manageOnly && isActive && (
                        <button
                          type="button"
                          className="profile-picker__btn profile-picker__btn--edit"
                          onClick={() =>
                            navigate('/profile-edit', { state: { from: '/profile-picker' } })
                          }
                          aria-label={t('Edit profile {name}', { name: p.name })}
                          title={`Edit profile ${p.name}`}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 16.5V20h3.5L18.8 8.7l-3.5-3.5L4 16.5Z" />
                            <path d="m13.8 6.7 3.5 3.5M4 20l4.2-1" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        className="profile-picker__btn profile-picker__btn--delete"
                        onClick={() => handleDeleteRequest(p.id)}
                        aria-label={t('Delete profile {name}', { name: p.name })}
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                  {!IS_BETRAYALS_EDITION && !manageOnly && isActive && <ProfileSeasonStatus />}
                </div>
              )
            })}
          </div>
        )}

        {atLimit && !showCreateForm && (
          <div className="profile-picker__limit-notice">
            <span>⚠️</span>
            <div>
              {t('You can keep up to {count} profiles. Delete one to make room.', {
                count: MAX_PROFILES,
              })}
            </div>
          </div>
        )}

        {playerAccount && accountSyncStatus === 'syncing' && (
          <p role="status">{t('Syncing profiles…')}</p>
        )}

        {playerAccount && accountSyncStatus === 'error' && (
          <p role="status">{t('Could not sync profiles. Open Account to retry.')}</p>
        )}

        {!atLimit && !waitingForAccountSync && accountKnown && (
          <>
            {profiles.length > 0 && (
              <div className="profile-picker__divider">
                <span className="profile-picker__divider-line" />
                <span className="profile-picker__divider-label">{t('or')}</span>
                <span className="profile-picker__divider-line" />
              </div>
            )}

            {!showCreateForm ? (
              <>
                {isGuest && (
                  <div className="profile-picker__save-invite" role="note">
                    <span className="profile-picker__save-invite-icon" aria-hidden="true">
                      ✦
                    </span>
                    <span>
                      <strong>Keep your season</strong>
                      <small>Create a profile to save your progress.</small>
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  className={`profile-picker__btn profile-picker__btn--create${isGuest ? ' profile-picker__btn--save-spotlight' : ''}`}
                  style={{ width: '100%', marginBottom: 12 }}
                  onClick={() => {
                    // Keep the legacy in-place draft mounted until the router commits the
                    // transition. In production the Changing room route replaces it in the
                    // same interaction; this also gives a safe fallback if navigation fails.
                    if (!IS_BETRAYALS_EDITION) setShowCreateForm(true)
                    navigate('/profile/dressing-room', {
                      state: {
                        from: IS_BETRAYALS_EDITION ? returnTo : '/',
                        createProfile: true,
                        adoptGuestRun: !IS_BETRAYALS_EDITION && isGuest && hasGuestRunProgress,
                        ...(playerAccount && { playerAccountId: playerAccount.id }),
                        ...(manageOnly && { fromPlayerAccount: true }),
                      },
                    })
                  }}
                >
                  ➕ {t('Create New Profile')}
                </button>
              </>
            ) : (
              <div
                className={`profile-picker__create${isGuest ? ' profile-picker__create--save-spotlight' : ''}`}
              >
                <p className="profile-picker__create-title">New Profile</p>
                {isGuest && (
                  <div className="profile-picker__save-invite" role="note">
                    <span className="profile-picker__save-invite-icon" aria-hidden="true">
                      ✦
                    </span>
                    <span>
                      <strong>Save this season to your profile</strong>
                      <small>Your current progress will stay right where it is.</small>
                    </span>
                  </div>
                )}
                {createStep === 'look' ? (
                  <div className="profile-picker__look-step">
                    <h2>{t('Choose your look')}</h2>
                    <p>Your name. Your story. Your style.</p>
                    <AppearanceCarousel
                      selectedId={newLookId}
                      onSelect={setNewLookId}
                      onConfirm={() => {
                        if (hasAppearanceLookAccess(newLookId, null, isVip))
                          setCreateStep('details')
                      }}
                      confirmLabel={
                        hasAppearanceLookAccess(newLookId, null, isVip)
                          ? t('Choose this look')
                          : 'VIP look'
                      }
                      accessText={
                        hasAppearanceLookAccess(newLookId, null, isVip)
                          ? 'Included'
                          : 'VIP exclusive during profile creation'
                      }
                    />
                    <button
                      type="button"
                      className="profile-picker__btn--cancel"
                      onClick={cancelCreate}
                    >
                      {t('Cancel')}
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="profile-picker__look-note">
                      Your chosen look represents you in the game. A photo here appears on your
                      local profile card.
                    </p>
                    <div className="profile-picker__create-photo-section">
                      <div className="profile-picker__create-photo-wrap">
                        <ProfilePhotoPreview
                          className="profile-picker__create-photo-img"
                          photoUrl={newPhotoPreview}
                          appearance={{ kind: 'catalog', lookId: newLookId, revision: 1 }}
                          alt="Selected profile portrait"
                        />
                        <button
                          type="button"
                          className="profile-picker__create-photo-btn"
                          onClick={() => fileInputRef.current?.click()}
                          aria-label="Upload profile photo"
                          disabled={savingProfile}
                        >
                          📷
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          style={{ display: 'none' }}
                          onChange={handleNewPhotoChange}
                          disabled={savingProfile}
                        />
                      </div>
                      <div className="profile-picker__create-photo-copy">
                        <span className="profile-picker__create-photo-label">
                          {t('Profile Photo')}
                        </span>
                        <span className="profile-picker__create-photo-hint">
                          Upload from your gallery
                        </span>
                        {processingPhoto && (
                          <span className="profile-picker__create-photo-processing">
                            {t('Processing image...')}
                          </span>
                        )}
                      </div>
                    </div>
                    <label className="profile-picker__create-label" htmlFor="profile-create-name">
                      {t('Display name')} <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="profile-create-name"
                      className="profile-picker__input"
                      type="text"
                      placeholder="Enter display name"
                      maxLength={24}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      autoFocus
                      required
                    />
                    <label className="profile-picker__create-label" htmlFor="profile-create-age">
                      {t('Age')} <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="profile-create-age"
                      className="profile-picker__input"
                      type="number"
                      min="0"
                      max="120"
                      step="1"
                      placeholder="Enter your age"
                      value={newAge}
                      onChange={(e) => setNewAge(e.target.value)}
                      required
                    />
                    <label className="profile-picker__create-label" htmlFor="profile-create-sex">
                      {t('Sex (Reality storylines)')} <span aria-hidden="true">*</span>
                    </label>
                    <select
                      id="profile-create-sex"
                      className="profile-picker__input"
                      value={newSex}
                      onChange={(e) => setNewSex(e.target.value)}
                      required
                    >
                      <option value="" disabled>
                        {t('Select your sex')}
                      </option>
                      <option value="Male">{t('Male')}</option>
                      <option value="Female">{t('Female')}</option>
                      <option value="Other">{t('Other')}</option>
                      <option value="Prefer not to say">{t('Prefer not to say')}</option>
                    </select>
                    <ProfileEmailFields
                      form={emailForm}
                      idPrefix="profile-create"
                      disabled={savingProfile}
                    />
                    <ProfileOptionalDetails value={newBio} onChange={setNewBio} />
                    <div className="profile-picker__create-actions">
                      <GameBackButton
                        className="profile-picker__create-back"
                        label={t('Back to looks')}
                        showLabel
                        disabled={savingProfile}
                        onClick={() => {
                          setCreateStep('look')
                        }}
                      />
                      <button
                        type="button"
                        className="profile-picker__btn profile-picker__btn--create"
                        disabled={!canCreateProfile || processingPhoto || savingProfile}
                        onClick={() => void handleCreate()}
                      >
                        {savingProfile ? t('Saving…') : t('Create Profile')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {!IS_BETRAYALS_EDITION && !manageOnly && !showCreateForm && (
          <>
            <div className="profile-picker__divider">
              <span className="profile-picker__divider-line" />
              <span className="profile-picker__divider-label">play without saving</span>
              <span className="profile-picker__divider-line" />
            </div>
            <div className="profile-picker__guest">
              <button
                type="button"
                className="profile-picker__btn--guest"
                onClick={handleGuestMode}
              >
                Continue as Guest
              </button>
              <p className="profile-picker__guest-warning">
                ⚠️ Guest mode — stats and season archives will not be saved.
              </p>
            </div>
          </>
        )}
      </div>
      <ConfirmExitModal
        open={Boolean(pendingSwitchId)}
        title={t('Switch Profile?')}
        description={t(
          'Switching to "{name}" will leave the current screen. Your saved season and Surveyeval progress stay attached to this profile.',
          { name: switchTarget?.name ?? '' }
        )}
        confirmLabel={t('Switch')}
        cancelLabel={t('Keep Playing')}
        onConfirm={() => {
          if (pendingSwitchId) commitSwitch(pendingSwitchId)
          setPendingSwitchId(null)
        }}
        onCancel={() => {
          setPendingSwitchId(null)
          if (autoSelectingSingle)
            navigate('/profile/account', { replace: true, state: { entryFrom: returnTo } })
        }}
      />

      <ConfirmExitModal
        open={Boolean(pendingResumeId)}
        title={t('Resume saved game?')}
        description={t(
          'This profile already has saved progress. Resume it now, or switch profiles without loading the saved game yet.'
        )}
        confirmLabel={t('Resume')}
        cancelLabel={t('Not Now')}
        onConfirm={() => {
          if (pendingResumeId) commitResume(pendingResumeId)
          setPendingResumeId(null)
        }}
        onCancel={() => {
          if (pendingResumeId) commitWithoutResume(pendingResumeId)
          setPendingResumeId(null)
        }}
      />

      <ConfirmExitModal
        open={pendingGuest}
        title="Enter Guest Mode?"
        description="Switching to guest mode will leave the current season. Stats and archives will not be saved."
        confirmLabel="Guest Mode"
        cancelLabel={t('Keep Playing')}
        onConfirm={() => {
          setPendingGuest(false)
          commitGuest()
        }}
        onCancel={() => setPendingGuest(false)}
      />

      <ConfirmExitModal
        open={pendingHome}
        title={t('Leave for Home?')}
        description={t(
          'Returning home now will leave the current game in memory. Your latest autosave remains available from Play.'
        )}
        confirmLabel={t('Go Home')}
        cancelLabel={t('Stay Here')}
        onConfirm={commitHome}
        onCancel={() => setPendingHome(false)}
      />

      <ConfirmExitModal
        open={Boolean(pendingDeleteId)}
        title={t('Delete Profile?')}
        description={
          deleteTarget?.playerAccountId
            ? t(
                '"{name}" and its data on this device will be permanently removed. Its synced account copy will also be deleted when you next connect with that account.',
                { name: deleteTarget.name }
              )
            : t('"{name}" and all associated data on this device will be permanently removed.', {
                name: deleteTarget?.name ?? '',
              })
        }
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        onConfirm={() => {
          if (pendingDeleteId) void commitDelete(pendingDeleteId)
        }}
        onCancel={() => setPendingDeleteId(null)}
      />
    </>
  )
}
