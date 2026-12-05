import { Camera, Target, MessageSquare, TrendingUp, Award, Clock } from 'lucide-react'
import Card from '../ui/Card'

const features = [
  {
    icon: Camera,
    title: 'Real-time Posture Monitoring',
    description: 'AI-powered camera tracking detects your body position and movement patterns during exercises.',
  },
  {
    icon: Target,
    title: 'Body Landmark Detection',
    description: 'Precise detection of key body points using MediaPipe Pose Landmarker technology.',
  },
  {
    icon: MessageSquare,
    title: 'Live Feedback for Each Rep',
    description: 'Get instant voice and written feedback on every repetition to correct your form.',
  },
  {
    icon: Award,
    title: 'Physiotherapist Review',
    description: 'Certified physiotherapists review your sessions and provide personalized recommendations.',
  },
  {
    icon: TrendingUp,
    title: 'Progress Tracking',
    description: 'Monitor your recovery journey with detailed charts and performance metrics.',
  },
  {
    icon: Clock,
    title: 'Personalized Recommendations',
    description: 'Receive exercise suggestions tailored to your specific injury and recovery goals.',
  },
]

export default function Features() {
  return (
    <section id="features" className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
            Powerful Features for Your Recovery
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Our AI-powered platform combines cutting-edge technology with professional healthcare expertise.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature, index) => (
            <Card key={index} variant="bordered" className="p-6 hover:shadow-lg transition-shadow">
              <div className="p-3 bg-primary-100 rounded-lg w-fit mb-4">
                <feature.icon className="w-6 h-6 text-primary-600" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">{feature.title}</h3>
              <p className="text-gray-600">{feature.description}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
