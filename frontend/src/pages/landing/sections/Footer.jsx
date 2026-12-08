import assets from '../../../assets';

export default function Footer({ onLogin, onGetStarted, onOpenPrivacy, onOpenTerms }) {
  const footerColumns = [
    {
      title: 'PLATFORM',
      links: [
        { label: 'Why Pivodent', href: '#features' },
        { label: 'Messenger Chatbot', href: '#chatbot-demo' },
        { label: 'Email Automation', href: '#email-automation' },
        { label: 'Patient EHR & e-Rx', href: '#patient-record' },
      ],
    },
    {
      title: 'PRODUCT',
      links: [
        { label: "What's Included", href: '#modules' },
        { label: 'Data Protection', href: '#security' },
        { label: 'Pricing', href: '#pricing' },
        { label: 'FAQ', href: '#faq' },
      ],
    },
    {
      title: 'GET STARTED',
      links: [
        { label: 'Clinic Portal Login', action: onLogin },
        { label: 'Start 14-Day Free Trial', action: onGetStarted || onLogin },
        { label: 'contact@pivodent.ph', href: 'mailto:contact@pivodent.ph' },
      ],
    },
  ];

  const socialIcons = [
    { name: 'Facebook', icon: assets.footerFacebook, href: 'https://facebook.com', scale: 'scale-100' },
    { name: 'Gmail', icon: assets.footerGmail, href: 'mailto:contact@pivodent.ph', scale: 'scale-100' },
    { name: 'Messenger', icon: assets.footerMessenger, href: 'https://m.me', scale: 'scale-100' },
    { name: 'Meta for Developers', icon: assets.footerMeta, href: 'https://developers.facebook.com', scale: 'scale-100' },
  ];

  return (
    <footer className="relative bg-[#041411] text-slate-300 select-none overflow-hidden pt-16 pb-10">
      <div className="max-w-7xl mx-auto px-6 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12">
          {/* Brand Identity Block */}
          <div className="md:col-span-5 pr-0 md:pr-10">
            <a href="#" className="inline-flex items-center mb-4 group">
              <img
                src={assets.pivodentLogoWhite || assets.pivodentLogo}
                alt="Pivodent Logo"
                className="h-9 md:h-11 w-auto object-contain transition-transform group-hover:scale-103"
              />
            </a>
            <p className="text-[#00D28A] text-[11.5px] uppercase tracking-widest font-black mb-3">
              Dental Practice Management SaaS
            </p>
            <p className="text-slate-400 text-[15px] leading-relaxed max-w-sm">
              Messenger booking, patient EHR, digital prescriptions, and clinic scheduling built for dental practices in the Philippines.
            </p>
          </div>

          {/* 3 Clean Working Link Columns */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            {footerColumns.map(col => (
              <div key={col.title} className="flex flex-col gap-3">
                <h4 className="text-white text-[13px] font-extrabold uppercase tracking-wider mb-1">
                  {col.title}
                </h4>
                {col.links.map(link => (
                  link.action ? (
                    <button
                      key={link.label}
                      type="button"
                      onClick={link.action}
                      className="text-left text-slate-400 hover:text-white text-[14.5px] transition-colors duration-200 w-fit cursor-pointer"
                    >
                      {link.label}
                    </button>
                  ) : (
                    <a
                      key={link.label}
                      href={link.href}
                      className="text-slate-400 hover:text-white text-[14.5px] transition-colors duration-200 w-fit block"
                    >
                      {link.label}
                    </a>
                  )
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-[13.5px]">
            <p className="text-slate-500">
              © {new Date().getFullYear()} Pivodent. All rights reserved.
            </p>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onOpenPrivacy) {
                  e.preventDefault();
                  onOpenPrivacy();
                }
              }}
              className="text-slate-400 hover:text-white transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onOpenTerms) {
                  e.preventDefault();
                  onOpenTerms();
                }
              }}
              className="text-slate-400 hover:text-white transition-colors"
            >
              Terms of Service
            </a>
          </div>

          <div className="flex items-center gap-3">
            {socialIcons.map(item => (
              <a
                key={item.name}
                href={item.href}
                target={item.href.startsWith('http') ? '_blank' : undefined}
                rel={item.href.startsWith('http') ? 'noreferrer' : undefined}
                aria-label={item.name}
                className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center transition-all duration-300 hover:scale-110 hover:opacity-90 shrink-0"
              >
                <img
                  src={item.icon}
                  alt={item.name}
                  className={`w-full h-full object-contain ${item.scale || 'scale-100'}`}
                />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
