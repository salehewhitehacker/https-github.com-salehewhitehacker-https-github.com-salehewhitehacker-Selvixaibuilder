import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import type { LegalDocumentId } from '../../shared/types/models.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { LanguageSelector } from './LanguageSelector.tsx';

interface AppWelcomeScreenProps {
  onGetStarted: () => void;
  onLogin: () => void;
  onOpenLegal: (doc: LegalDocumentId) => void;
}

/**
 * Full-screen mobile/app welcome screen shown right after the Selvix logo splash
 * when launching the app unauthenticated (never renders the marketing website).
 */
export const AppWelcomeScreen: React.FC<AppWelcomeScreenProps> = ({
  onGetStarted,
  onLogin,
  onOpenLegal,
}) => {
  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col justify-between overflow-hidden bg-white text-[#050B1A] select-none"
      style={{
        background:
          'radial-gradient(ellipse 130% 62% at 50% 100%, #7CC4FF 0%, #B8E1FF 34%, #E6F4FF 62%, #FFFFFF 86%)',
      }}
    >
      {/* Subtle top bar with optional language selector */}
      <div className="relative z-10 w-full flex items-center justify-end px-5 pt-5">
        <LanguageSelector variant="compact" />
      </div>

      {/* Centered Hero Stack */}
      <motion.main
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center max-w-md w-full mx-auto -mt-8"
      >
        <motion.div
          initial={{ scale: 0.88, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mb-7"
        >
          <BrandLogo
            size={132}
            className="drop-shadow-[0_14px_34px_rgba(0,87,255,0.18)]"
          />
        </motion.div>

        <h1 className="font-display font-extrabold tracking-tight text-[#050B1A] leading-[1.08] text-[clamp(2rem,8.5vw,2.75rem)]">
          <span className="block">Describe It. Build It.</span>
          <span className="block text-[#0052FF]">Launch It.</span>
        </h1>

        <p className="mt-4 text-[17px] sm:text-lg leading-relaxed text-[#3B4254] max-w-[330px] font-normal">
          Turn ideas into apps, websites and software by chatting with AI.
        </p>

        <div className="mt-10 w-full space-y-3.5 max-w-[340px]">
          <button
            type="button"
            onClick={onGetStarted}
            className="w-full h-14 rounded-full bg-gradient-to-r from-[#0057FF] to-[#0044DD] hover:from-[#004CE0] hover:to-[#0039C2] active:scale-[0.985] text-white font-display font-bold text-lg shadow-[0_12px_28px_rgba(0,72,255,0.34)] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onLogin}
            className="w-full h-14 rounded-full bg-white/85 hover:bg-white active:scale-[0.985] border-2 border-[#7AAEFF]/75 text-[#050B1A] font-display font-bold text-lg shadow-[0_6px_18px_rgba(0,87,255,0.08)] transition-all flex items-center justify-center cursor-pointer"
          >
            <span>Log In</span>
          </button>
        </div>
      </motion.main>

      {/* Bottom Legal Links */}
      <footer className="relative z-10 w-full px-6 pb-8 pt-4 text-center">
        <p className="text-[13px] leading-relaxed text-[#1F2937] max-w-xs mx-auto">
          By continuing, you agree to our{' '}
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="text-[#0047FF] font-semibold underline underline-offset-2 hover:text-[#0033CC] cursor-pointer"
          >
            Terms &amp; Conditions
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="text-[#0047FF] font-semibold underline underline-offset-2 hover:text-[#0033CC] cursor-pointer"
          >
            Privacy Policy
          </button>
        </p>
      </footer>
    </div>
  );
};
