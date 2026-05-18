import { Progress } from '@/components/ui/progress'
import { scoreColor } from '@/lib/utils'

interface ScoreDisplayProps {
  score: {
    totalScore: number
    profileFit: number
    skillCoverage: number
    urgency: number
    effort: number
    payoff: number
    explanation?: string
  }
}

export function ScoreDisplay({ score }: ScoreDisplayProps) {
  const dims = [
    { label: 'Profile Fit', value: score.profileFit },
    { label: 'Skill Coverage', value: score.skillCoverage },
    { label: 'Urgency', value: score.urgency },
    { label: 'Low Effort', value: 100 - score.effort },
    { label: 'Payoff', value: score.payoff },
  ]
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className={`text-4xl font-bold tabular-nums ${scoreColor(score.totalScore)}`}>
          {score.totalScore}
        </span>
        <div>
          <div className="text-sm text-zinc-400">Fit Score</div>
          <div className="text-xs text-zinc-600">out of 100</div>
        </div>
      </div>
      <div className="space-y-2">
        {dims.map(({ label, value }) => (
          <div key={label}>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-zinc-400">{label}</span>
              <span className={scoreColor(value)}>{value}</span>
            </div>
            <Progress value={value} />
          </div>
        ))}
      </div>
      {score.explanation && (
        <p className="text-xs text-zinc-500 leading-relaxed">{score.explanation}</p>
      )}
    </div>
  )
}
