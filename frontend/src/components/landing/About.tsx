import { Heart, Target, Shield } from 'lucide-react'
import Card from '../ui/Card'

export default function About() {
  return (
    <section id="about" className="py-20 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
            About PhysioSense
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            We're committed to making quality physiotherapy accessible to everyone, everywhere.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
          <div>
            <h3 className="text-2xl font-semibold text-gray-900 mb-4">Our Mission</h3>
            <p className="text-gray-600 mb-6 leading-relaxed">
              PhysioSense was founded with a simple but powerful vision: to bring professional-grade physiotherapy monitoring to people's homes. We believe that everyone deserves access to quality rehabilitation support, regardless of location or financial constraints.
            </p>
            <p className="text-gray-600 leading-relaxed">
              By combining cutting-edge AI technology with the expertise of certified physiotherapists, we've created a platform that delivers real-time feedback, tracks progress, and ensures proper exercise form - all from the comfort of your home.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Card variant="bordered" className="p-6 text-center">
              <div className="text-3xl font-bold text-primary-600 mb-2">10K+</div>
              <p className="text-sm text-gray-600">Active Users</p>
            </Card>
            <Card variant="bordered" className="p-6 text-center">
              <div className="text-3xl font-bold text-teal-600 mb-2">500+</div>
              <p className="text-sm text-gray-600">Physiotherapists</p>
            </Card>
            <Card variant="bordered" className="p-6 text-center">
              <div className="text-3xl font-bold text-green-600 mb-2">98%</div>
              <p className="text-sm text-gray-600">Accuracy</p>
            </Card>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          <Card variant="bordered" className="p-6 text-center">
            <div className="p-3 bg-primary-100 rounded-lg w-fit mx-auto mb-4">
              <Heart className="w-6 h-6 text-primary-600" />
            </div>
            <h4 className="text-lg font-semibold text-gray-900 mb-2">Patient-Centered</h4>
            <p className="text-gray-600 text-sm">
              Every feature is designed with the patient's recovery journey in mind.
            </p>
          </Card>

          <Card variant="bordered" className="p-6 text-center">
            <div className="p-3 bg-teal-100 rounded-lg w-fit mx-auto mb-4">
              <Target className="w-6 h-6 text-teal-600" />
            </div>
            <h4 className="text-lg font-semibold text-gray-900 mb-2">Evidence-Based</h4>
            <p className="text-gray-600 text-sm">
              Our exercise protocols are based on established physiotherapy principles.
            </p>
          </Card>

          <Card variant="bordered" className="p-6 text-center">
            <div className="p-3 bg-green-100 rounded-lg w-fit mx-auto mb-4">
              <Shield className="w-6 h-6 text-green-600" />
            </div>
            <h4 className="text-lg font-semibold text-gray-900 mb-2">Secure & Private</h4>
            <p className="text-gray-600 text-sm">
              Your health data is protected with enterprise-grade security measures.
            </p>
          </Card>
        </div>
      </div>
    </section>
  )
}
