import { Link } from 'react-router-dom'
import { ArrowRight, Camera, Activity, Shield } from 'lucide-react'
import Button from '../ui/Button'

export default function Hero() {
  return (
    <section className="bg-gradient-to-br from-primary-50 to-teal-50 py-20 lg:py-32">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <h1 className="text-4xl lg:text-5xl xl:text-6xl font-bold text-gray-900 leading-tight mb-6">
              AI-Powered Physiotherapy
              <span className="text-primary-600"> Monitoring</span>
            </h1>
            <p className="text-lg text-gray-600 mb-8 leading-relaxed">
              Perform physiotherapy exercises correctly at home with real-time camera-based posture detection and instant feedback. Get professional guidance from certified physiotherapists.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link to="/register">
                <Button variant="primary" size="lg" fullWidth>
                  Get Started
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>
              <Link to="/#how-it-works">
                <Button variant="outline" size="lg" fullWidth>
                  Learn More
                </Button>
              </Link>
            </div>

            <div className="flex gap-8 mt-12">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-primary-100 rounded-lg">
                  <Camera className="w-6 h-6 text-primary-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">Real-time</p>
                  <p className="text-sm text-gray-600">Posture Monitoring</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-3 bg-teal-100 rounded-lg">
                  <Activity className="w-6 h-6 text-teal-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">Expert</p>
                  <p className="text-sm text-gray-600">Physio Review</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-3 bg-green-100 rounded-lg">
                  <Shield className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">Private</p>
                  <p className="text-sm text-gray-600">Secure Platform</p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="bg-white rounded-2xl shadow-2xl p-8 relative">
              <div className="aspect-video bg-gradient-to-br from-gray-100 to-gray-200 rounded-xl flex items-center justify-center">
                <div className="text-center">
                  <Camera className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500 font-medium">Camera-based Exercise Monitoring</p>
                </div>
              </div>
              <div className="absolute -bottom-4 -right-4 bg-primary-600 text-white p-4 rounded-xl shadow-lg">
                <p className="text-2xl font-bold">98%</p>
                <p className="text-sm">Accuracy</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
