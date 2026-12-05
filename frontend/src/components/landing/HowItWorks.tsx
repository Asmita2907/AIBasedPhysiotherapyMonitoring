import { UserPlus, FileText, Dumbbell, Video, BarChart3, MessageCircle } from 'lucide-react'
import Card from '../ui/Card'

const steps = [
  {
    icon: UserPlus,
    title: 'Register & Create Profile',
    description: 'Sign up and create your patient profile with injury information and recovery goals.',
  },
  {
    icon: FileText,
    title: 'Receive Exercise Recommendations',
    description: 'Get personalized exercise suggestions based on your specific condition and needs.',
  },
  {
    icon: Dumbbell,
    title: 'Select & Read Instructions',
    description: 'Choose exercises from your recommended list and review detailed instructions.',
  },
  {
    icon: Video,
    title: 'Start Camera-Based Session',
    description: 'Begin your exercise with real-time AI monitoring through your device camera.',
  },
  {
    icon: MessageCircle,
    title: 'Receive Instant Feedback',
    description: 'Get live voice and written feedback on every repetition to correct your form.',
  },
  {
    icon: BarChart3,
    title: 'Track Progress & Get Reviews',
    description: 'Review session summaries, track your progress, and receive physiotherapist feedback.',
  },
]

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="py-20 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
            How It Works
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Get started in minutes with our simple recovery workflow.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {steps.map((step, index) => (
            <div key={index} className="relative">
              <Card variant="bordered" className="p-6 h-full">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 bg-primary-600 text-white rounded-full flex items-center justify-center font-bold">
                      {index + 1}
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="p-2 bg-primary-100 rounded-lg w-fit mb-3">
                      <step.icon className="w-5 h-5 text-primary-600" />
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">{step.title}</h3>
                    <p className="text-gray-600 text-sm">{step.description}</p>
                  </div>
                </div>
              </Card>
              {index < steps.length - 1 && (
                <div className="hidden lg:block absolute top-1/2 -right-4 transform -translate-y-1/2 z-10">
                  <div className="w-8 h-8 bg-primary-200 rounded-full flex items-center justify-center">
                    <div className="w-2 h-2 bg-primary-600 rounded-full" />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
