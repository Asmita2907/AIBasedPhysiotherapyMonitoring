import { Dumbbell, Heart, User, Move } from 'lucide-react'
import Card from '../ui/Card'

const exercises = [
  {
    icon: Move,
    name: 'Bicep Curl',
    target: 'Arms',
    difficulty: 'Beginner',
    description: 'Strengthen your biceps with controlled arm movements.',
  },
  {
    icon: Dumbbell,
    name: 'Shoulder Press',
    target: 'Shoulders',
    difficulty: 'Intermediate',
    description: 'Build shoulder strength and improve posture.',
  },
  {
    icon: User,
    name: 'Squat',
    target: 'Legs',
    difficulty: 'Beginner',
    description: 'Strengthen your legs and improve lower body mobility.',
  },
  {
    icon: Heart,
    name: 'Wall Push-up',
    target: 'Chest & Arms',
    difficulty: 'Beginner',
    description: 'Gentle chest and arm strengthening exercise.',
  },
]

export default function Exercises() {
  return (
    <section id="exercises" className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
            Supported Exercises
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            A growing library of exercises with AI-powered form correction.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {exercises.map((exercise, index) => (
            <Card key={index} variant="bordered" className="p-6 hover:shadow-lg transition-shadow">
              <div className="p-3 bg-teal-100 rounded-lg w-fit mb-4">
                <exercise.icon className="w-6 h-6 text-teal-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-1">{exercise.name}</h3>
              <p className="text-sm text-primary-600 font-medium mb-2">{exercise.target}</p>
              <span className="inline-block px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full mb-3">
                {exercise.difficulty}
              </span>
              <p className="text-sm text-gray-600">{exercise.description}</p>
            </Card>
          ))}
        </div>

        <div className="text-center mt-12">
          <p className="text-gray-600 mb-4">More exercises coming soon...</p>
        </div>
      </div>
    </section>
  )
}
