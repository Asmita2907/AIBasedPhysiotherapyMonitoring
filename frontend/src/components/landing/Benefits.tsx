import { CheckCircle, Users, Calendar, Shield } from 'lucide-react'
import Card from '../ui/Card'

const patientBenefits = [
  'Exercise at home on your schedule',
  'Real-time feedback prevents injury',
  'Professional physiotherapist reviews',
  'Track progress with detailed analytics',
  'Cost-effective alternative to in-person sessions',
]

const physioBenefits = [
  'Monitor multiple patients remotely',
  'Review exercise sessions with video playback',
  'Provide personalized feedback and recommendations',
  'Track patient progress over time',
  'Efficient workflow with automated assignment',
]

export default function Benefits() {
  return (
    <section className="py-20 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
            Benefits for Everyone
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Whether you're a patient or a physiotherapist, our platform enhances the recovery experience.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          <Card variant="bordered" className="p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-3 bg-primary-100 rounded-lg">
                <Users className="w-6 h-6 text-primary-600" />
              </div>
              <h3 className="text-2xl font-semibold text-gray-900">For Patients</h3>
            </div>
            <ul className="space-y-4">
              {patientBenefits.map((benefit, index) => (
                <li key={index} className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-primary-600 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">{benefit}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card variant="bordered" className="p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-3 bg-teal-100 rounded-lg">
                <Calendar className="w-6 h-6 text-teal-600" />
              </div>
              <h3 className="text-2xl font-semibold text-gray-900">For Physiotherapists</h3>
            </div>
            <ul className="space-y-4">
              {physioBenefits.map((benefit, index) => (
                <li key={index} className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">{benefit}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="mt-12">
          <Card variant="bordered" className="p-6 bg-primary-50 border-primary-200">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-primary-200 rounded-lg flex-shrink-0">
                <Shield className="w-6 h-6 text-primary-700" />
              </div>
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Privacy & Security First</h4>
                <p className="text-gray-700 text-sm">
                  Your video data never leaves your device during exercise sessions. Only landmark and angle data is stored for review. All data is encrypted and protected with enterprise-grade security.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  )
}
