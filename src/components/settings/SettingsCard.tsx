import React from 'react'

type SettingsCardProps = {
  title: string
  icon?: React.ReactNode
  description?: string
  children: React.ReactNode
}

export default function SettingsCard({ title, icon, description, children }: SettingsCardProps) {
  return (
    <section className="card space-y-4 transition-all duration-300 hover:border-slate-700">
      <div className="flex items-start gap-3">
        <div className="mt-1 rounded-lg bg-slate-800 p-2 text-slate-200">{icon}</div>
        <div>
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          {description && <p className="text-sm text-slate-400">{description}</p>}
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  )
}
