import { useEffect, useState } from 'react';
import { Check, Copy, QrCode, Share2, Sparkles, Users, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useAuth } from '../context/AuthContext';
import { getInviteCount, incrementInviteCount } from '../lib/communityTools';
import { nativeShare } from '../lib/native';

export function InviteFriendsModal({ onClose }: { onClose: () => void }) {
  const { user, profile, lang, theme } = useAuth();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [invitesSent, setInvitesSent] = useState(() => getInviteCount());

  const refCode =
    profile?.username?.trim() ||
    user?.id?.slice(0, 8) ||
    'friend';

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://hanyar-tsira.app/';
  const inviteUrl = `${baseUrl}?ref=${encodeURIComponent(refCode)}`;

  const shareMessage =
    lang === 'ha'
      ? `Assalamu Alaikum! Ina gayyatarka zuwa manhajar Hanyar Tsira domin sauraron karatuttukan Al-Kur'ani, Tafsir, Muhadara, Addu'o'i da Lokutan Sallah kyauta. Shiga ta wannan hanyar:\n${inviteUrl}`
      : lang === 'ar'
        ? `السلام عليكم! أدعوك لتجربة تطبيق طريق النجاة للاستماع إلى القرآن الكريم والدروس العلمية والأذكار ومواقيت الصلاة:\n${inviteUrl}`
        : `Assalamu Alaikum! Join me on Hanyar Tsira for authentic Quran recitations, audio/video lectures, Hisnul Muslim Du'as, and prayer times:\n${inviteUrl}`;

  useEffect(() => {
    let active = true;
    const isDark =
      theme === 'dark' ||
      (theme === 'system' &&
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('dark'));

    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: isDark ? '#FFA500' : '#1D4ED8',
        light: isDark ? '#171717' : '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [inviteUrl, theme]);

  const recordInvite = () => {
    setInvitesSent(incrementInviteCount());
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      recordInvite();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleNativeShare = async () => {
    const res = await nativeShare({
      title: 'Hanyar Tsira — Guidance for a Better Life',
      text: shareMessage,
      url: inviteUrl,
    });
    if (res !== 'failed') recordInvite();
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(shareMessage)}`;

  const heading =
    lang === 'ha'
      ? 'Gayyaci Abokai & Iyali'
      : lang === 'ar'
        ? 'دعوة الأصدقاء والعائلة'
        : 'Invite Friends & Family';

  const subtitle =
    lang === 'ha'
      ? 'Raba lada mai gudana (Sadaqah Jariyah) ta hanyar gayyatar wasu su amfana da karatuttuka da ibada.'
      : lang === 'ar'
        ? 'شارك الأجر والصدقة الجارية بدعوة الآخرين للاستفادة من الدروس والقرآن والأذكار.'
        : 'Share continuous reward (Sadaqah Jariyah) by inviting others to benefit from lectures, Quran & Du’as.';

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm ht-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 sm:p-6 shadow-2xl space-y-5 ht-modal-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#EFF6FF] dark:bg-[#FFA500]/15 text-[#2563EB] dark:text-[#FFA500] flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                {heading}
              </h2>
              <p className="text-xs font-semibold text-[#2563EB] dark:text-[#FFA500] tabular-nums">
                {lang === 'ha'
                  ? `Gayyata da aka aika: ${invitesSent}`
                  : lang === 'ar'
                    ? `الدعوات المرسلة: ${invitesSent}`
                    : `Invites shared: ${invitesSent}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#475569] dark:text-[#BDBDBD] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#475569] dark:text-[#BDBDBD] leading-relaxed">
          {subtitle}
        </p>

        {/* Scannable QR Code Card */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-4 gap-2.5">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Hanyar Tsira Invite QR Code"
              className="w-40 h-40 rounded-xl border border-[#DBEAFE] dark:border-[#333333]"
            />
          ) : (
            <div className="w-40 h-40 rounded-xl flex items-center justify-center border border-[#DBEAFE] dark:border-[#333333]">
              <QrCode className="w-10 h-10 text-[#2563EB] dark:text-[#FFA500]" />
            </div>
          )}
          <span className="text-[11px] font-medium text-[#475569] dark:text-[#BDBDBD] flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FFA500]" />
            <span>
              {lang === 'ha'
                ? 'Haskaka da kamera domin budewa nan take'
                : lang === 'ar'
                  ? 'امسح الرمز لفتح التطبيق مباشرة'
                  : 'Scan with any phone camera to open instantly'}
            </span>
          </span>
        </div>

        {/* Copy Link Box */}
        <div className="flex items-center gap-2 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] p-2">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            aria-label="Invite link"
            className="min-w-0 flex-1 bg-transparent px-2 text-xs font-mono text-[#0F172A] dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] dark:bg-[#FFA500] px-3 py-1.5 text-xs font-bold text-white dark:text-[#0B0B0B] shrink-0 cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>
              {copied
                ? lang === 'ha'
                  ? 'An kwafa'
                  : 'Copied'
                : lang === 'ha'
                  ? 'Kwafi Link'
                  : 'Copy Link'}
            </span>
          </button>
        </div>

        {/* Share Channels */}
        <div className="grid grid-cols-3 gap-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={recordInvite}
            className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] text-xs font-bold text-[#0F172A] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FFA500]"
          >
            WhatsApp
          </a>
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={recordInvite}
            className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] text-xs font-bold text-[#0F172A] dark:text-white hover:border-[#2563EB] dark:hover:border-[#FFA500]"
          >
            Telegram
          </a>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] dark:bg-[#FFA500] text-xs font-bold text-white dark:text-[#0B0B0B] cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{lang === 'ha' ? 'Raba' : lang === 'ar' ? 'مشاركة' : 'Share'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
