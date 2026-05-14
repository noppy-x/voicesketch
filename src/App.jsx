import { useState } from 'react'
import { StartScreen } from './components/StartScreen'
import { SessionScreen } from './components/SessionScreen'

export default function App() {
  const [phase, setPhase] = useState('start')
  const [caseDetails, setCaseDetails] = useState(null)
  const [sessionId, setSessionId] = useState('')

  return (
    <div className="flex min-h-dvh flex-col">
      {phase === 'start' ? (
        <StartScreen
          onBegin={(d) => {
            setCaseDetails(d)
            setSessionId(
              typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : String(Date.now()),
            )
            setPhase('session')
          }}
        />
      ) : (
        <SessionScreen
          key={sessionId}
          sessionId={sessionId}
          caseDetails={caseDetails}
          onNewSession={() => setPhase('start')}
        />
      )}
    </div>
  )
}
