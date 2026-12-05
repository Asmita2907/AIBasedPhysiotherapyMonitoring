import { Mail, Phone, MapPin, Activity, ShieldCheck } from 'lucide-react'

export default function PublicFooter() {
  return (
    <footer className="bg-[#0D1714] text-white border-t border-[#172B26]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-8 h-8 rounded-lg bg-[#176B52] flex items-center justify-center text-white">
                <Activity className="w-5 h-5" />
              </div>
              <span className="text-xl font-bold tracking-tight text-white">
                Physio<span className="text-[#238A83]">Sense</span>
              </span>
            </div>
            <p className="text-sm text-[#DFE8E2]/70 leading-relaxed mb-4">
              PhysioSense — AI-Based Physiotherapy Monitoring System. Empowering accurate, supervised recovery and exercise rehabilitation at home.
            </p>
            <div className="flex items-center gap-2 text-xs text-[#5BA48E]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Certified Clinician Supervised</span>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#DFE8E2] mb-4">Quick Navigation</h4>
            <ul className="space-y-2.5 text-sm text-[#DFE8E2]/70">
              <li><a href="#features" className="hover:text-white transition-colors">Platform Features</a></li>
              <li><a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a></li>
              <li><a href="#exercises" className="hover:text-white transition-colors">Exercise Library</a></li>
              <li><a href="#about" className="hover:text-white transition-colors">Clinical Evidence</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#DFE8E2] mb-4">Support & Contact</h4>
            <ul className="space-y-2.5 text-sm text-[#DFE8E2]/70">
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#5BA48E]" />
                <span>support@physiosense.health</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#5BA48E]" />
                <span>+1 (800) 555-PHYSIO</span>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#5BA48E]" />
                <span>Healthcare Tech Center</span>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#DFE8E2] mb-4">Clinical & Safety</h4>
            <ul className="space-y-2.5 text-sm text-[#DFE8E2]/70">
              <li><a href="#" className="hover:text-white transition-colors">Patient Privacy & HIPAA</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Terms of Care</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Safety Guidelines</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[#172B26] mt-10 pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-[#DFE8E2]/50 gap-4">
          <p>&copy; {new Date().getFullYear()} PhysioSense — AI-Based Physiotherapy Monitoring System. All rights reserved.</p>
          <p>Supervised medical rehabilitation software designed for clinical follow-up.</p>
        </div>
      </div>
    </footer>
  )
}
