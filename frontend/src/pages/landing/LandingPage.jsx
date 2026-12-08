import { useEffect } from 'react';

// Section Components
import Navbar from './sections/Navbar';
import Hero from './sections/Hero';
import PainPoints from './sections/PainPoints';
import ChatbotDemo from './sections/ChatbotDemo';
import EmailAutomation from './sections/EmailAutomation';
import PatientRecord from './sections/PatientRecord';
import Modules from './sections/Modules';
import Security from './sections/Security';
import UseCases from './sections/UseCases';
import Pricing from './sections/Pricing';
import FAQ from './sections/FAQ';
import CTABanner from './sections/CTABanner';
import Footer from './sections/Footer';

export default function LandingPage(props) {
  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

  /* Mouse glow with momentum dampening lag — pauses rAF when idle */
  useEffect(() => {
    const glow = document.getElementById('mouseGlow');
    if (!glow) return undefined;

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let glowX = mouseX;
    let glowY = mouseY;
    let tid = null;
    let animId = null;

    glow.style.left = '0px';
    glow.style.top = '0px';
    glow.style.willChange = 'transform, opacity';
    glow.style.transform = `translate3d(${glowX}px, ${glowY}px, 0) translate(-50%, -50%)`;

    const updateGlow = () => {
      const dx = mouseX - glowX;
      const dy = mouseY - glowY;

      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        glowX = mouseX;
        glowY = mouseY;
        glow.style.transform = `translate3d(${glowX}px, ${glowY}px, 0) translate(-50%, -50%)`;
        animId = null;
        return;
      }

      glowX += dx * 0.08;
      glowY += dy * 0.08;
      glow.style.transform = `translate3d(${glowX}px, ${glowY}px, 0) translate(-50%, -50%)`;
      animId = requestAnimationFrame(updateGlow);
    };

    const handleMouseMove = (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      glow.style.opacity = '1';
      clearTimeout(tid);
      tid = setTimeout(() => {
        glow.style.opacity = '0.5';
      }, 1000);

      if (animId === null) {
        animId = requestAnimationFrame(updateGlow);
      }
    };

    document.addEventListener('mousemove', handleMouseMove, { passive: true });

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      if (animId !== null) {
        cancelAnimationFrame(animId);
      }
      clearTimeout(tid);
    };
  }, []);

  return (
    <div className="bg-linear-to-br from-[#ffffff] via-[#f0f7ff] to-[#e6f0fa] text-on-background antialiased min-h-screen relative overflow-x-hidden selection:bg-primary selection:text-on-primary">
      {/* Mouse Glow Overlay */}
      <div className="mouse-glow" id="mouseGlow" />

      <Navbar {...props} />
      <Hero {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <PainPoints {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <ChatbotDemo {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <EmailAutomation {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <PatientRecord {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <Modules {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <Security {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <UseCases {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <Pricing {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <FAQ {...props} />
      <hr className="border-none h-px bg-linear-to-r from-transparent via-slate-200 to-transparent mx-auto max-w-5xl" />
      <CTABanner {...props} />
      <Footer {...props} />
    </div>
  );
}
