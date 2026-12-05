import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'

const faqs = [
  {
    question: 'How accurate is the exercise monitoring?',
    answer: 'Our AI-powered system achieves 98% accuracy in detecting body landmarks and evaluating exercise form. The confidence scoring system ensures that uncertain movements are flagged for professional review.',
  },
  {
    question: 'Is my video data stored?',
    answer: 'During exercise sessions, video is processed locally on your device and never leaves. Only skeleton landmark data and angle measurements are stored. Optional video recording can be enabled for physiotherapist review, stored securely in encrypted storage.',
  },
  {
    question: 'Do I need special equipment?',
    answer: 'No special equipment is needed. You just need a device with a camera (smartphone, tablet, or laptop) and enough space to perform the exercises. Most exercises can be done without any additional equipment.',
  },
  {
    question: 'Can I use this without a physiotherapist?',
    answer: 'Yes, you can use the system independently for real-time feedback and progress tracking. However, having an assigned physiotherapist provides additional benefits like personalized exercise recommendations and professional reviews.',
  },
  {
    question: 'Is this a substitute for medical treatment?',
    answer: 'No, PhysioSense is a supportive tool for physiotherapy exercises, not a replacement for professional medical treatment. Always consult with your healthcare provider for medical advice and treatment decisions.',
  },
]

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <section id="faq" className="py-20 bg-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
            Frequently Asked Questions
          </h2>
          <p className="text-lg text-gray-600">
            Find answers to common questions about our platform.
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, index) => (
            <div
              key={index}
              className="border border-gray-200 rounded-lg overflow-hidden"
            >
              <button
                onClick={() => setOpenIndex(openIndex === index ? null : index)}
                className="w-full px-6 py-4 text-left flex items-center justify-between bg-white hover:bg-gray-50 transition-colors"
              >
                <span className="font-semibold text-gray-900">{faq.question}</span>
                {openIndex === index ? (
                  <ChevronUp className="w-5 h-5 text-gray-500 flex-shrink-0 ml-4" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-500 flex-shrink-0 ml-4" />
                )}
              </button>
              {openIndex === index && (
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
                  <p className="text-gray-700">{faq.answer}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
