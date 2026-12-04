import assets from '../assets';

export default function NotFoundPage({ isAuthenticated, onGoHome }) {
  const attemptedPath = typeof window !== 'undefined' ? window.location.pathname : '';

  return (
    <div
      className="min-h-screen w-full bg-[#f3f8f7] flex flex-col items-center justify-center p-6"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <div className="bg-white border border-[#dfeae8] rounded-[16px] p-8 sm:p-10 w-full max-w-[460px] shadow-[0px_22px_60px_0px_rgba(23,61,57,0.08)] flex flex-col items-center text-center">
        {/* Brand Icon */}
        <div className="bg-[#eef8f7] border border-[#cde2df] rounded-[12px] size-[54px] flex items-center justify-center mb-5">
          <img
            src={assets.dashboardLogo || assets.pivodentLogo}
            alt="Pivodent"
            className="w-[34px] h-[34px] object-contain"
          />
        </div>

        {/* 404 Badge */}
        <span className="inline-block px-3 py-1 rounded-full bg-[#fff7f6] border border-[#f1d0cd] text-[#bd534d] text-[11px] font-bold tracking-[1.1px] uppercase mb-3">
          Error 404
        </span>

        <h1 className="text-[#102f2e] text-[24px] font-bold leading-[32px]">
          Page not found
        </h1>

        <p className="text-[#7d9290] text-[13px] leading-[20px] mt-2">
          The route{' '}
          <code className="px-1.5 py-0.5 rounded bg-[#f2f8f7] border border-[#dfeae8] text-[#315451] text-[12px] font-mono break-all">
            {attemptedPath}
          </code>{' '}
          does not exist or may have been moved.
        </p>

        <div className="w-full border-t border-[#e9f0ef] mt-6 pt-6 flex flex-col sm:flex-row items-center gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="w-full sm:flex-1 bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#f7faf9] transition-colors cursor-pointer"
          >
            Go Back
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="w-full sm:flex-1 border border-[#218f8a] rounded-[10px] h-[40px] px-[15px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95 transition-all cursor-pointer"
            style={{
              backgroundImage: 'linear-gradient(165.56deg, rgb(18, 82, 79) 0%, rgb(3, 168, 162) 100%)',
            }}
          >
            {isAuthenticated ? 'Back to Dashboard' : 'Back to Home'}
          </button>
        </div>
      </div>
    </div>
  );
}
