import Character from './Character'
import { Card, Wordmark } from './ui'

// Login / signup frame: wordmark, the Cat, and a white card holding the form.
export default function AuthLayout({ title, children, footer }) {
  return (
    <div className="min-h-screen bg-bg flex flex-col items-center justify-center px-5 py-10">
      <Wordmark as="p" size={20} />
      <div className="mt-6 mb-5">
        <Character kind="cat" mood="Calm" size={96} />
      </div>
      <Card as="main" className="w-full max-w-[420px] md:max-w-[480px] p-6 md:p-8">
        <h1 className="text-lg font-bold text-ink text-center mb-6">{title}</h1>
        {children}
      </Card>
      {footer && <p className="text-base text-muted text-center mt-6">{footer}</p>}
    </div>
  )
}
