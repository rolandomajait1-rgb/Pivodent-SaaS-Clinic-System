import { motion } from 'framer-motion';
import { PRICING_PLANS, FADE_UP_VARIANTS, STAGGER_CONTAINER_VARIANTS, STAGGER_ITEM_VARIANTS } from '../constants.jsx';
import UnifiedBackground from './UnifiedBackground.jsx';

export default function Pricing({ onGetStarted, onLogin }) {
  return (
    <section id="pricing" className="py-16 md:py-24 border-y border-outline-variant/20 relative">
      <UnifiedBackground />
      <div className="max-w-[1280px] mx-auto px-4">
        <motion.div className="text-center mb-14" variants={FADE_UP_VARIANTS} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }}>
          <h2 className="text-[32px] md:text-[56px] font-black leading-[1.18] pb-2 mb-3 text-transparent bg-clip-text bg-linear-to-r from-primary via-teal-600 to-primary-container">
            Simple, Transparent Pricing
          </h2>
          <p className="font-body-lg text-[18px] text-on-surface-variant max-w-xl mx-auto">
            No hidden fees. No per-dentist charges. Choose the plan that fits your clinic—upgrade or cancel anytime.
          </p>
        </motion.div>

        {/* Pricing Cards */}
        <motion.div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch pt-6" variants={STAGGER_CONTAINER_VARIANTS} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-60px' }}>
          {PRICING_PLANS.map((plan) => (
            <motion.div
              key={plan.name}
              variants={STAGGER_ITEM_VARIANTS}
              whileHover={plan.highlight ? { scale: 1.04 } : { y: -6, scale: 1.02 }}
              className={`rounded-3xl border p-10 relative transition-all duration-300 flex flex-col justify-between ${
                plan.highlight
                  ? 'featured-pricing-card text-on-primary border-transparent shadow-[0_24px_60px_rgba(0,78,71,0.28)] md:scale-[1.03] z-10'
                  : 'bg-surface-container-lowest border-outline-variant/50'
              }`}
            >
              {plan.badge && (
                <span className={`absolute -top-4 left-1/2 -translate-x-1/2 px-5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-widest shadow-lg whitespace-nowrap z-20 ${
                  plan.highlight ? 'bg-primary-fixed text-on-primary-fixed' : 'bg-secondary-container text-secondary'
                }`}>{plan.badge}</span>
              )}
              <div className="mb-8">
                <p className={`font-data-tabular text-[12px] font-bold uppercase tracking-widest mb-2 ${plan.highlight ? 'text-emerald-200/90 font-extrabold' : 'text-outline'}`}>{plan.name}</p>
                <div className="flex items-end gap-1 mb-1">
                  <span className={`font-black text-[46px] leading-none ${plan.highlight ? 'text-white' : 'text-on-background'}`}>{plan.price}</span>
                  <span className={`text-[15px] font-semibold mb-2 ${plan.highlight ? 'text-white/70' : 'text-outline'}`}>{plan.period}</span>
                </div>
                <p className={`text-[15px] ${plan.highlight ? 'text-white/95 font-medium' : 'text-on-surface-variant'}`}>{plan.tagline}</p>
              </div>
              <hr className={`border-0 h-px mb-6 ${plan.highlight ? 'bg-white/10' : 'bg-outline-variant/30'}`} />
              <ul className="space-y-3 flex-1 mb-8">
                {plan.features.map(f => (
                  <li key={f} className={`flex items-start gap-3 text-[15px] leading-relaxed ${plan.highlight ? 'text-white font-medium' : 'text-on-surface-variant'}`}>
                    <span className={`material-symbols-outlined shrink-0 mt-1 ${plan.highlight ? 'text-emerald-300' : 'text-primary'}`} style={{ fontSize: '15px', fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                    {f}
                  </li>
                ))}
              </ul>
              <motion.button onClick={onGetStarted || onLogin} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className={`w-full py-3.5 rounded-xl font-bold text-[14px] uppercase tracking-wide transition-all cursor-pointer ${
                plan.highlight
                  ? 'bg-primary-fixed text-on-primary-fixed hover:bg-white hover:text-primary'
                  : 'bg-primary text-white hover:bg-primary-container'
              }`}>{plan.cta}</motion.button>
            </motion.div>
          ))}
        </motion.div>

        <motion.p className="text-center text-on-surface-variant text-[15px] mt-10 font-medium" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.3 }} viewport={{ once: true }}>
          All plans include a <strong className="text-primary font-bold">14-day free trial</strong> with full access and no credit card required. Upgrade or cancel anytime.
        </motion.p>
      </div>
    </section>
  );
}
