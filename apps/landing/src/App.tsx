import { ContactLead } from './components/ContactLead';
import { Ecosystem } from './components/Ecosystem';
import { FAQ } from './components/FAQ';
import { Footer } from './components/Footer';
import { Hero } from './components/Hero';
import { HowItWorks } from './components/HowItWorks';
import { Navbar } from './components/Navbar';
import { PricingArea } from './components/PricingArea';
import { Services } from './components/Services';
import { CmsProvider } from './data/CmsContext';

export function App() {
  return (
    <CmsProvider>
      <Navbar />
      <main>
        <Hero />
        <Services />
        <HowItWorks />
        <Ecosystem />
        <PricingArea />
        <FAQ />
        <ContactLead />
      </main>
      <Footer />
    </CmsProvider>
  );
}
