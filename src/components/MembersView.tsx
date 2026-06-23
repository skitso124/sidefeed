import React from 'react'
import type { User } from '../types'

type MemberWithRole = User & { groupRole: 'owner' | 'admin' | 'member' }

export default function MembersView({ members, privacy }: { members: MemberWithRole[]; privacy?: string }) {
  return (
    <section>
      <header className="mb-4">
        <h2 className="text-3xl font-bold">Members</h2>
        <p className="text-sm text-slate-400">{privacy}</p>
      </header>

      <div className="grid gap-3">
        {members.map(m => (
          <div key={m.id} className="card flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-slate-700 flex items-center justify-center font-semibold overflow-hidden">
              {m.avatarUrl ? <img src={m.avatarUrl} alt={m.name} className="h-full w-full object-cover" /> : m.name[0]}
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold">{m.name}</div>
                  <div className="text-sm text-slate-400 capitalize">{m.groupRole}</div>
                </div>
                <div className={`text-sm ${(m.status === 'Online' || m.status === 'online') ? 'text-green-400' : 'text-slate-500'}`}>
                  {(m.status === 'Online' || m.status === 'online') ? 'Online' : 'Offline'}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <button className="bg-indigo-600 px-4 py-2 rounded">Invite (placeholder)</button>
      </div>
    </section>
  )
}
