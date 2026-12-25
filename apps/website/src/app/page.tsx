import Hero from '@/components/Hero';
import VideoSection from '@/components/VideoSection';
import OurApproach from '@/components/Approach';
import HowItWorks from '@/components/HowItWorks';
import About from '@/components/About';
import Consultation from '@/components/Consultation';
import Partners from '@/components/Patners';
import Contact from '@/components/Contact';
import Download from '@/components/Download';
import { SiteFooter } from '@/components/site-chrome';

export default function HomePage() {
  return (
    <>
      <Hero />
      <VideoSection />
      <OurApproach />
      <HowItWorks />
      <About />
      <Consultation />
      <Partners />
      <Contact />
      <Download />
      <SiteFooter />
    </>
  );
}
