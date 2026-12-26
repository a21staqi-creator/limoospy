import React from 'react';
import { Heart } from 'lucide-react';

interface LimooFooterProps {
  compact?: boolean;
  className?: string;
}

/** Signature brand footer displayed across every screen. */
export const LimooSignatureFooter: React.FC<LimooFooterProps> = ({
  compact = false,
  className = '',
}) => (
  <footer
    className={`w-full flex items-center justify-center gap-1.5 text-center text-[#8993A4]/85 select-none ${
      compact ? 'py-1.5 text-[10px]' : 'py-2.5 text-[11px]'
    } ${className}`}
  >
    <span>ساخته شده با عشق</span>
    <Heart className="h-3 w-3 text-[#C6F432] fill-[#C6F432] inline shrink-0" aria-hidden="true" />
    <span>توسط</span>
    <span className="font-bold text-[#C6F432]">لیمو</span>
  </footer>
);
