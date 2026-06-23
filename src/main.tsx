import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { FriendsProvider } from './context/FriendsContext'
import { GroupProvider } from './context/GroupContext'
import { SettingsProvider } from './context/SettingsContext'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <ProfileProvider>
        <FriendsProvider>
          <GroupProvider>
            <SettingsProvider>
              <App />
            </SettingsProvider>
          </GroupProvider>
        </FriendsProvider>
      </ProfileProvider>
    </AuthProvider>
  </React.StrictMode>
)
