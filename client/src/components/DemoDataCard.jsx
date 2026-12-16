import { useState } from 'react'
import { Link } from 'react-router-dom'
import Character from './Character'
import { Card, Button } from './ui'
import { DEMO_ROW_COUNT, loadDemoData } from '../lib/demoData'

// Home's empty state: log a first spend, or fill the account with sample data (F7).

export default function DemoDataCard({ onLoaded }) {
  const [step, setStep] = useState('idle') // idle | confirm | loading | error
  const [progress, setProgress] = useState({ done: 0, total: DEMO_ROW_COUNT })
  const [message, setMessage] = useState('')

  const load = async () => {
    setStep('loading')
    try {
      const { added } = await loadDemoData((done, total) => setProgress({ done, total }))
      if (added === 0) {
        setMessage("Couldn't add the sample spends. Check that you're online and try again.")
        setStep('error')
        return
      }
      onLoaded?.()
    } catch {
      // Only thrown when the session ended mid-way; the app is already going to log in.
      setStep('idle')
    }
  }

  return (
    <Card as="section" aria-labelledby="demo-title" className="flex flex-col items-center text-center gap-3">
      <Character kind="cat" mood={step === 'error' ? 'Sad' : 'Calm'} size={80} />
      <h2 id="demo-title" className="text-lg font-bold text-ink">Nothing logged yet</h2>

      {step === 'idle' && (
        <>
          <p className="text-base text-muted">Log your first spend, or try FINE with three weeks of sample spending.</p>
          <Link
            to="/log"
            className="ui-btn w-full h-14 rounded-field bg-primary text-white font-semibold text-md inline-flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Log a spend
          </Link>
          <Button variant="outline" className="w-full" onClick={() => setStep('confirm')}>
            Load demo data
          </Button>
        </>
      )}

      {step === 'confirm' && (
        <>
          <p className="text-base text-ink">
            This adds 3 weeks of sample spending ({DEMO_ROW_COUNT} spends) to this account. There's no undo yet, so a separate demo account is best.
          </p>
          <div className="flex gap-2 w-full">
            <Button variant="outline" className="flex-1" onClick={() => setStep('idle')}>Cancel</Button>
            <Button className="flex-1 !h-11" onClick={load}>Add sample data</Button>
          </div>
        </>
      )}

      {step === 'loading' && (
        <div className="w-full" role="status" aria-live="polite">
          <p className="text-base text-ink">Adding {progress.done} of {progress.total}...</p>
          <div className="h-2 w-full rounded-pill bg-line mt-3 overflow-hidden" aria-hidden="true">
            <div
              className="h-full bg-primary transition-[width] duration-300"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {step === 'error' && (
        <>
          <p className="text-base text-muted" role="alert">{message}</p>
          <Button variant="outline" onClick={load}>Try again</Button>
        </>
      )}
    </Card>
  )
}
