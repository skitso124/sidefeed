import React, { useMemo, useState } from 'react'
import {
  Bell,
  AlertCircle,
  Brush,
  Camera,
  ChevronRight,
  Database,
  Eye,
  KeyRound,
  LifeBuoy,
  Lock,
  Monitor,
  Newspaper,
  Search,
  Shield,
  StickyNote,
  UserCircle2
} from 'lucide-react'
import { useSettings } from '../context/SettingsContext'
import { useGroups } from '../context/GroupContext'
import { useProfile } from '../context/ProfileContext'
import SettingsCard from './settings/SettingsCard'
import ToggleSwitch from './settings/ToggleSwitch'
import type { AppearanceMode, FeedSort, UploadQuality } from '../types/settings'
import type { NotificationPreferences } from '../services/firebase/notificationService'
import { uploadImageToUserPath, validateImageFile } from '../services/firebase/storageService'

const accentOptions = ['#7c3aed', '#06b6d4', '#22c55e', '#f97316', '#ef4444']

export default function SettingsPage({
  notificationPrefs,
  onUpdateNotificationPrefs,
  onRequestBrowserPermission
}: {
  notificationPrefs?: NotificationPreferences
  onUpdateNotificationPrefs?: (patch: Partial<NotificationPreferences>) => Promise<void> | void
  onRequestBrowserPermission?: () => Promise<void> | void
}) {
  const { settings, updateSettings, resetAllSettings } = useSettings()
  const { profile, setProfile } = useProfile()
  const { groups, currentGroup, allUsers, updateGroup, generateInviteLink, removeMember, promoteAdmin, deleteGroup, cleanupDuplicateDefaultGroups } = useGroups()
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [profileDraft, setProfileDraft] = useState({
    displayName: profile.displayName,
    username: profile.username,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl
  })

  React.useEffect(() => {
    setProfileDraft({
      displayName: profile.displayName,
      username: profile.username,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl
    })
  }, [profile.displayName, profile.username, profile.bio, profile.avatarUrl])

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(null), 1800)
  }

  const query = search.trim().toLowerCase()
  const currentAdminId = String(currentGroup?.adminId || currentGroup?.ownerId || '')
  const isGroupAdmin = !!currentGroup && currentAdminId === String(profile.id)
  const ownedStarterGroups = groups.filter(group => String(group.adminId || group.ownerId) === String(profile.id) && group.name.trim() === 'My First Group')

  const saveProfile = () => {
    setProfile(prev => ({
      ...prev,
      displayName: profileDraft.displayName.trim() || prev.displayName,
      username: profileDraft.username.trim(),
      bio: profileDraft.bio.trim(),
      avatarUrl: profileDraft.avatarUrl
    }))
    notify('Profile changes saved')
  }

  const uploadImageAndGetAsset = async (file: File) => {
    validateImageFile(file)
    return uploadImageToUserPath(file)
  }

  const sectionMatches = useMemo(() => {
    const terms = {
      profile: 'profile picture display name username bio',
      notifications: 'notifications comments likes sidenotes mentions push quiet hours',
      privacy: 'privacy private online read receipts direct messages blocked users',
      appearance: 'appearance dark light system compact accent color',
      feed: 'feed preferences pinned sidenotes autoplay sort recent popular',
      media: 'media storage upload quality cache download usage',
      sidenotes: 'sidenote archive reminders resolved',
      security: 'security password two-factor sessions devices',
      about: 'about version terms privacy support feedback',
      group: 'group settings invite link remove member promote admin group name description',
      account: 'account logout delete'
    }

    if (!query) return Object.fromEntries(Object.keys(terms).map(k => [k, true])) as Record<string, boolean>

    return Object.fromEntries(Object.entries(terms).map(([k, v]) => [k, v.includes(query)])) as Record<string, boolean>
  }, [query])

  return (
    <section className="space-y-6">
      <header className="space-y-3">
        <h2 className="text-3xl font-bold">Settings</h2>
        <p className="text-sm text-slate-400">Tune SideFeed exactly how your crew likes to use it.</p>
        <div className="relative max-w-xl">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search settings"
            className="w-full rounded-xl border border-slate-800 bg-[#0e1620] py-2 pl-9 pr-3 text-sm text-slate-100 outline-none transition-all duration-200 focus:border-indigo-500"
          />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {sectionMatches.profile && (
          <SettingsCard title="Profile" icon={<UserCircle2 size={18} />} description="Control your identity and personal details.">
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 overflow-hidden rounded-full border border-slate-700 bg-slate-800">
                {profileDraft.avatarUrl ? (
                  <img src={profileDraft.avatarUrl} alt="avatar" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400"><Camera size={18} /></div>
                )}
              </div>
              <label className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700">
                Upload picture
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={async e => {
                    const file = e.currentTarget.files?.[0]
                    if (!file) return
                    const previewUrl = URL.createObjectURL(file)
                    setProfileDraft(prev => ({ ...prev, avatarUrl: previewUrl }))
                    try {
                      const uploaded = await uploadImageAndGetAsset(file)
                      setProfileDraft(prev => ({ ...prev, avatarUrl: uploaded.imageUrl }))
                      notify('Profile picture uploaded')
                    } catch (error) {
                      notify(error instanceof Error ? error.message : 'Failed to upload profile picture')
                    } finally {
                      URL.revokeObjectURL(previewUrl)
                      if (e.currentTarget) e.currentTarget.value = ''
                    }
                  }}
                />
              </label>
            </div>
            <input
              className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
              value={profileDraft.displayName}
              onChange={e => setProfileDraft(prev => ({ ...prev, displayName: e.target.value }))}
              placeholder="Display name"
            />
            <input
              className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
              value={profileDraft.username}
              onChange={e => setProfileDraft(prev => ({ ...prev, username: e.target.value }))}
              placeholder="Username"
            />
            <textarea
              className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
              rows={3}
              value={profileDraft.bio}
              onChange={e => setProfileDraft(prev => ({ ...prev, bio: e.target.value }))}
              placeholder="About me"
            />
            <button onClick={saveProfile} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500">
              Save Changes
            </button>
          </SettingsCard>
        )}

        {sectionMatches.notifications && (
          <SettingsCard title="Notifications" icon={<Bell size={18} />} description="Choose what should get your attention.">
            <ToggleSwitch checked={notificationPrefs?.chatMessages ?? true} onChange={value => onUpdateNotificationPrefs && onUpdateNotificationPrefs({ chatMessages: value })} label="Main chat messages" />
            <ToggleSwitch checked={notificationPrefs?.sidefeedActivity ?? true} onChange={value => onUpdateNotificationPrefs && onUpdateNotificationPrefs({ sidefeedActivity: value })} label="Sidefeed activity" />
            <ToggleSwitch checked={notificationPrefs?.sidenoteActivity ?? true} onChange={value => onUpdateNotificationPrefs && onUpdateNotificationPrefs({ sidenoteActivity: value })} label="Sidenote activity" />
            <ToggleSwitch checked={notificationPrefs?.mentions ?? true} onChange={value => onUpdateNotificationPrefs && onUpdateNotificationPrefs({ mentions: value })} label="Mentions" />
            <ToggleSwitch checked={notificationPrefs?.repliesToMyActivity ?? true} onChange={value => onUpdateNotificationPrefs && onUpdateNotificationPrefs({ repliesToMyActivity: value })} label="Replies to my activity" />
            <ToggleSwitch checked={notificationPrefs?.browserNotifications ?? false} onChange={value => {
              if (value && onRequestBrowserPermission) {
                void onRequestBrowserPermission()
                return
              }
              if (onUpdateNotificationPrefs) void onUpdateNotificationPrefs({ browserNotifications: value })
            }} label="Browser notifications" />
            <ToggleSwitch checked={notificationPrefs?.notificationSounds ?? false} onChange={value => onUpdateNotificationPrefs && onUpdateNotificationPrefs({ notificationSounds: value })} label="Notification sounds" />
            <input
              className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
              value={settings.notifications.quietHours}
              onChange={e => updateSettings(prev => ({ ...prev, notifications: { ...prev.notifications, quietHours: e.target.value } }))}
              placeholder="Quiet hours"
            />
          </SettingsCard>
        )}

        {sectionMatches.privacy && (
          <SettingsCard title="Privacy" icon={<Lock size={18} />} description="Protect your account and visibility.">
            <ToggleSwitch checked={settings.privacy.privateProfile} onChange={value => updateSettings(prev => ({ ...prev, privacy: { ...prev.privacy, privateProfile: value } }))} label="Private profile" />
            <ToggleSwitch checked={settings.privacy.showOnlineStatus} onChange={value => updateSettings(prev => ({ ...prev, privacy: { ...prev.privacy, showOnlineStatus: value } }))} label="Show online status" />
            <ToggleSwitch checked={settings.privacy.readReceipts} onChange={value => updateSettings(prev => ({ ...prev, privacy: { ...prev.privacy, readReceipts: value } }))} label="Read receipts" />
            <ToggleSwitch checked={settings.privacy.allowDirectMessages} onChange={value => updateSettings(prev => ({ ...prev, privacy: { ...prev.privacy, allowDirectMessages: value } }))} label="Allow direct messages" />
            <div className="rounded-xl border border-slate-800 bg-[#0e1620] p-3">
              <div className="mb-2 text-sm font-medium">Blocked users</div>
              <div className="space-y-1 text-sm text-slate-300">
                {settings.privacy.blockedUsers.map(user => (
                  <div key={user} className="flex items-center justify-between rounded-lg bg-slate-800 px-2 py-1">
                    <span>@{user}</span>
                    <button
                      className="text-xs text-indigo-300 hover:text-indigo-200"
                      onClick={() => updateSettings(prev => ({ ...prev, privacy: { ...prev.privacy, blockedUsers: prev.privacy.blockedUsers.filter(u => u !== user) } }))}
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </SettingsCard>
        )}

        {sectionMatches.appearance && (
          <SettingsCard title="Appearance" icon={<Brush size={18} />} description="Dial in the visual style of SideFeed.">
            <div className="grid grid-cols-3 gap-2">
              {(['dark', 'light', 'system'] as AppearanceMode[]).map(mode => (
                <button
                  key={mode}
                  onClick={() => updateSettings(prev => ({ ...prev, appearance: { ...prev.appearance, mode } }))}
                  className={`rounded-lg border px-2 py-2 text-sm capitalize ${settings.appearance.mode === mode ? 'border-indigo-500 bg-indigo-500/20' : 'border-slate-700 bg-slate-800'}`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <ToggleSwitch checked={settings.appearance.compactFeed} onChange={value => updateSettings(prev => ({ ...prev, appearance: { ...prev.appearance, compactFeed: value } }))} label="Compact feed mode" />
            <div>
              <div className="mb-2 text-sm font-medium">Accent color</div>
              <div className="flex gap-2">
                {accentOptions.map(color => (
                  <button
                    key={color}
                    className={`h-8 w-8 rounded-full border-2 ${settings.appearance.accentColor === color ? 'border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: color }}
                    onClick={() => updateSettings(prev => ({ ...prev, appearance: { ...prev.appearance, accentColor: color } }))}
                  />
                ))}
              </div>
            </div>
          </SettingsCard>
        )}

        {sectionMatches.feed && (
          <SettingsCard title="Feed Preferences" icon={<Newspaper size={18} />} description="Control ranking and playback behavior.">
            <ToggleSwitch checked={settings.feed.pinnedFirst} onChange={value => updateSettings(prev => ({ ...prev, feed: { ...prev.feed, pinnedFirst: value } }))} label="Show pinned posts first" />
            <ToggleSwitch checked={settings.feed.showSideNotesInFeed} onChange={value => updateSettings(prev => ({ ...prev, feed: { ...prev.feed, showSideNotesInFeed: value } }))} label="Show SideNotes in feed" />
            <ToggleSwitch checked={settings.feed.autoPlayVideos} onChange={value => updateSettings(prev => ({ ...prev, feed: { ...prev.feed, autoPlayVideos: value } }))} label="Auto-play videos" />
            <div className="space-y-2">
              <div className="text-sm font-medium">Sort feed by</div>
              <div className="grid grid-cols-3 gap-2">
                {(['recent', 'popular', 'pinned'] as FeedSort[]).map(sort => (
                  <button
                    key={sort}
                    onClick={() => updateSettings(prev => ({ ...prev, feed: { ...prev.feed, sortBy: sort } }))}
                    className={`rounded-lg border px-2 py-2 text-sm capitalize ${settings.feed.sortBy === sort ? 'border-indigo-500 bg-indigo-500/20' : 'border-slate-700 bg-slate-800'}`}
                  >
                    {sort}
                  </button>
                ))}
              </div>
            </div>
          </SettingsCard>
        )}

        {sectionMatches.media && (
          <SettingsCard title="Media & Storage" icon={<Database size={18} />} description="Manage media quality and local storage.">
            <div className="space-y-2">
              <div className="text-sm font-medium">Upload quality</div>
              <div className="grid grid-cols-4 gap-2">
                {(['original', 'high', 'medium', 'low'] as UploadQuality[]).map(quality => (
                  <button
                    key={quality}
                    onClick={() => updateSettings(prev => ({ ...prev, mediaStorage: { ...prev.mediaStorage, uploadQuality: quality } }))}
                    className={`rounded-lg border px-2 py-2 text-xs uppercase ${settings.mediaStorage.uploadQuality === quality ? 'border-indigo-500 bg-indigo-500/20' : 'border-slate-700 bg-slate-800'}`}
                  >
                    {quality}
                  </button>
                ))}
              </div>
            </div>
            <ToggleSwitch checked={settings.mediaStorage.autoDownloadMedia} onChange={value => updateSettings(prev => ({ ...prev, mediaStorage: { ...prev.mediaStorage, autoDownloadMedia: value } }))} label="Auto-download media" />
            <div className="rounded-xl border border-slate-800 bg-[#0e1620] p-3 text-sm text-slate-300">Storage usage: {settings.mediaStorage.storageUsedMb} MB</div>
            <button
              className="rounded-lg border border-red-700 bg-red-900/30 px-3 py-2 text-sm text-red-200 hover:bg-red-900/50"
              onClick={() => {
                updateSettings(prev => ({ ...prev, mediaStorage: { ...prev.mediaStorage, storageUsedMb: 0 } }))
                notify('Media cache cleared')
              }}
            >
              Clear cache
            </button>
          </SettingsCard>
        )}

        {sectionMatches.sidenotes && (
          <SettingsCard title="SideNote Settings" icon={<StickyNote size={18} />} description="Tune SideNote lifecycle and reminders.">
            <ToggleSwitch checked={settings.sideNotes.autoArchiveCompleted} onChange={value => updateSettings(prev => ({ ...prev, sideNotes: { ...prev.sideNotes, autoArchiveCompleted: value } }))} label="Auto-archive completed SideNotes" />
            <ToggleSwitch checked={settings.sideNotes.enableReminders} onChange={value => updateSettings(prev => ({ ...prev, sideNotes: { ...prev.sideNotes, enableReminders: value } }))} label="Enable reminders" />
            <input
              className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
              value={settings.sideNotes.defaultReminderDuration}
              onChange={e => updateSettings(prev => ({ ...prev, sideNotes: { ...prev.sideNotes, defaultReminderDuration: e.target.value } }))}
              placeholder="Default reminder duration"
            />
            <ToggleSwitch checked={settings.sideNotes.showResolvedSideNotes} onChange={value => updateSettings(prev => ({ ...prev, sideNotes: { ...prev.sideNotes, showResolvedSideNotes: value } }))} label="Show resolved SideNotes" />
          </SettingsCard>
        )}

        {sectionMatches.security && (
          <SettingsCard title="Security" icon={<Shield size={18} />} description="Harden account access and sessions.">
            <button onClick={() => notify('Password flow opened')} className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-left hover:bg-slate-700">Change password</button>
            <ToggleSwitch checked={settings.security.twoFactorEnabled} onChange={value => updateSettings(prev => ({ ...prev, security: { ...prev.security, twoFactorEnabled: value } }))} label="Two-factor authentication" />
            <div className="rounded-xl border border-slate-800 bg-[#0e1620] p-3">
              <div className="mb-2 text-sm font-medium">Active sessions</div>
              <div className="space-y-1 text-sm text-slate-300">
                {settings.security.activeSessions.map(session => (
                  <div key={session} className="flex items-center gap-2"><ChevronRight size={13} /> {session}</div>
                ))}
              </div>
            </div>
            <button onClick={() => notify('All devices logged out')} className="rounded-lg border border-red-700 bg-red-900/30 px-3 py-2 text-sm text-red-200 hover:bg-red-900/50">
              Log out all devices
            </button>
          </SettingsCard>
        )}

        {sectionMatches.about && (
          <SettingsCard title="About" icon={<AlertCircle size={18} />} description="Legal info and support options.">
            <div className="rounded-xl border border-slate-800 bg-[#0e1620] p-3 text-sm text-slate-300">App version: {settings.about.appVersion}</div>
            <a href={settings.about.termsUrl} className="flex items-center gap-2 text-sm text-indigo-300 hover:text-indigo-200"><Monitor size={14} /> Terms of Service</a>
            <a href={settings.about.privacyUrl} className="flex items-center gap-2 text-sm text-indigo-300 hover:text-indigo-200"><Eye size={14} /> Privacy Policy</a>
            <a href={`mailto:${settings.about.supportEmail}`} className="flex items-center gap-2 text-sm text-indigo-300 hover:text-indigo-200"><LifeBuoy size={14} /> Contact Support</a>
            <a href={`mailto:${settings.about.feedbackEmail}`} className="flex items-center gap-2 text-sm text-indigo-300 hover:text-indigo-200"><KeyRound size={14} /> Send Feedback</a>
          </SettingsCard>
        )}

        {sectionMatches.group && currentGroup && (
          <SettingsCard title="Group Settings" icon={<Shield size={18} />} description="Manage this group's profile, invite flow, and member roles.">
            {!isGroupAdmin && <div className="text-sm text-slate-400">Admin access required for group-level changes.</div>}
            {isGroupAdmin && (
              <>
                <input
                  className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
                  value={currentGroup.name}
                  onChange={e => updateGroup(currentGroup.id, { name: e.target.value })}
                  placeholder="Group name"
                />
                <textarea
                  className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
                  rows={3}
                  value={currentGroup.description}
                  onChange={e => updateGroup(currentGroup.id, { description: e.target.value })}
                  placeholder="Group description"
                />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="w-full text-sm"
                  onChange={async e => {
                    const file = e.currentTarget.files?.[0]
                    if (!file) return
                    try {
                      const uploaded = await uploadImageAndGetAsset(file)
                      await updateGroup(currentGroup.id, {
                        imageUrl: uploaded.imageUrl,
                        imagePath: uploaded.imagePath,
                        imageWidth: uploaded.imageWidth,
                        imageHeight: uploaded.imageHeight,
                        imageMimeType: uploaded.imageMimeType
                      })
                      notify('Group image updated')
                    } catch (error) {
                      notify(error instanceof Error ? error.message : 'Failed to upload group image')
                    } finally {
                      if (e.currentTarget) e.currentTarget.value = ''
                    }
                  }}
                />
                <button
                  onClick={async () => {
                    const link = await generateInviteLink(currentGroup.id)
                    await navigator.clipboard?.writeText(link)
                    notify('New invite link generated and copied')
                  }}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700"
                >
                  Generate Invite Link
                </button>
                {ownedStarterGroups.length > 1 && (
                  <button
                    onClick={async () => {
                      const result = await cleanupDuplicateDefaultGroups()
                      notify(`Removed ${result.deletedGroupIds.length} duplicate starter group${result.deletedGroupIds.length === 1 ? '' : 's'}`)
                    }}
                    className="rounded-lg border border-amber-700 bg-amber-900/30 px-3 py-2 text-sm text-amber-200 hover:bg-amber-900/50"
                  >
                    Clean Up Duplicate Starter Groups
                  </button>
                )}
                <div className="rounded-xl border border-slate-800 bg-[#0e1620] p-3">
                  <div className="mb-2 text-sm font-medium">Members</div>
                  <div className="space-y-2">
                    {currentGroup.memberIds.map(memberId => {
                      const member = allUsers.find(u => String(u.id) === String(memberId))
                      const isAdmin = String(memberId) === currentAdminId
                      return (
                        <div key={memberId} className="flex items-center justify-between rounded-lg bg-slate-800 px-2 py-1">
                          <div>
                            <div className="text-sm">{member?.name || `User ${memberId}`}</div>
                            <div className="text-xs text-slate-400 capitalize">{isAdmin ? 'administrator' : 'member'}</div>
                          </div>
                          {!isAdmin && (
                            <div className="flex gap-2">
                              <button
                                onClick={async () => {
                                  if (!window.confirm(`Transfer administrator role to ${member?.name || 'this member'}?`)) return
                                  try {
                                    await promoteAdmin(currentGroup.id, String(memberId))
                                    notify('Administrator updated')
                                  } catch (error) {
                                    notify(error instanceof Error ? error.message : 'Failed to transfer admin')
                                  }
                                }}
                                className="text-xs text-indigo-300 hover:text-indigo-200"
                              >
                                Make Admin
                              </button>
                              <button
                                onClick={async () => {
                                  if (!window.confirm(`Remove ${member?.name || 'this member'} from the group?`)) return
                                  try {
                                    await removeMember(currentGroup.id, String(memberId))
                                    notify('Member removed')
                                  } catch (error) {
                                    notify(error instanceof Error ? error.message : 'Failed to remove member')
                                  }
                                }}
                                className="text-xs text-red-300 hover:text-red-200"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
                {isGroupAdmin && (
                  <button onClick={async () => {
                    if (!window.confirm('Delete this group?')) return
                    try {
                      await deleteGroup(currentGroup.id)
                      notify('Group deleted')
                    } catch (error) {
                      notify(error instanceof Error ? error.message : 'Failed to delete group')
                    }
                  }} className="rounded-lg border border-red-700 bg-red-900/30 px-3 py-2 text-sm text-red-200 hover:bg-red-900/50">
                    Delete Group
                  </button>
                )}
              </>
            )}
          </SettingsCard>
        )}

        {sectionMatches.account && (
          <SettingsCard title="Account Actions" icon={<Shield size={18} />} description="High-impact account controls.">
            <button onClick={() => notify('Logged out')} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700">Log Out</button>
            <button onClick={() => setShowDeleteConfirm(true)} className="rounded-lg border border-red-700 bg-red-900/30 px-3 py-2 text-sm text-red-200 hover:bg-red-900/50">Delete Account</button>
            <button onClick={() => setShowResetConfirm(true)} className="rounded-lg border border-amber-700 bg-amber-900/30 px-3 py-2 text-sm text-amber-200 hover:bg-amber-900/50">Reset All Settings</button>
          </SettingsCard>
        )}
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowDeleteConfirm(false)}>
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0b111b] p-4" onClick={e => e.stopPropagation()}>
            <h4 className="text-lg font-semibold">Delete account?</h4>
            <p className="mt-2 text-sm text-slate-400">This action is permanent and cannot be undone.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button className="rounded-lg bg-slate-700 px-3 py-2 text-sm" onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
              <button
                className="rounded-lg bg-red-700 px-3 py-2 text-sm"
                onClick={() => {
                  setShowDeleteConfirm(false)
                  notify('Account deletion requested')
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowResetConfirm(false)}>
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0b111b] p-4" onClick={e => e.stopPropagation()}>
            <h4 className="text-lg font-semibold">Reset all settings?</h4>
            <p className="mt-2 text-sm text-slate-400">This restores every section to default values.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button className="rounded-lg bg-slate-700 px-3 py-2 text-sm" onClick={() => setShowResetConfirm(false)}>Cancel</button>
              <button
                className="rounded-lg bg-amber-600 px-3 py-2 text-sm"
                onClick={() => {
                  resetAllSettings()
                  setShowResetConfirm(false)
                  notify('All settings reset')
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-pulse rounded-xl border border-slate-700 bg-[#0d1724] px-4 py-3 text-sm text-slate-100 shadow-2xl">
          {toast}
        </div>
      )}
    </section>
  )
}
