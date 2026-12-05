import PublicHeader from '../components/layout/PublicHeader'
import PublicFooter from '../components/layout/PublicFooter'
import Hero from '../components/landing/Hero'
import Features from '../components/landing/Features'
import HowItWorks from '../components/landing/HowItWorks'
import Exercises from '../components/landing/Exercises'
import Benefits from '../components/landing/Benefits'
import FAQ from '../components/landing/FAQ'
import About from '../components/landing/About'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <PublicHeader />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Exercises />
        <Benefits />
        <FAQ />
        <About />
      </main>
      <PublicFooter />
    </div>
  )
}
