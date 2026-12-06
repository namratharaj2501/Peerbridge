import React, { useState } from 'react';
import { Award, Printer } from 'lucide-react';

interface CertificateCardProps {
  badgeTitle: string;
  seniorName: string;
  seniorCollege?: string;
  juniorName: string;
  juniorCollege?: string;
  subject?: string;
  thankNote?: string;
  certificateCode: string;
  issuedDate: string;
  pointsAwarded?: number;
  isPreview?: boolean;
  onPrint?: () => void;
}

export const CertificateCard: React.FC<CertificateCardProps> = ({
  badgeTitle,
  seniorName,
  seniorCollege,
  juniorName,
  juniorCollege,
  subject,
  thankNote,
  certificateCode,
  issuedDate,
  pointsAwarded,
  isPreview = false,
  onPrint,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="print-only-certificate bg-white border-2 border-blue-900/20 rounded-xl p-6 sm:p-8 relative overflow-hidden">
      <div className="border border-slate-200 rounded-lg p-5 sm:p-7 bg-slate-50/40">
        {/* Top Row: Brand & Seal */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-blue-700 uppercase">
              PeerBridge Appreciation Record
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
              Certificate of Appreciation
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Voluntary Peer-Issued Mentoring Recognition{isPreview ? ' · Sample Preview' : ''}
            </p>
          </div>

          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
            {!imgFailed ? (
              <img
                src="/src/assets/images/certificate_seal_emblem_1796540007570.jpg"
                alt="PeerBridge academic seal emblem"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Award className="w-8 h-8 text-amber-600" />
            )}
          </div>
        </div>

        {/* Recipient Body */}
        <div className="mt-6 pt-5 border-t border-slate-200">
          <p className="text-xs text-slate-500">Presented with gratitude to</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-1">{seniorName}</p>
          {seniorCollege && <p className="text-xs text-slate-600 mt-0.5">{seniorCollege}</p>}

          <p className="text-sm text-slate-700 mt-4 leading-relaxed">
            In recognition of earning the{' '}
            <span className="font-semibold text-blue-800">{badgeTitle}</span> distinction for
            helpful, timely peer academic support
            {subject ? ` in ${subject}` : ''}.
          </p>

          {thankNote && (
            <blockquote className="mt-4 p-3.5 rounded-lg bg-white border border-slate-200 text-sm text-slate-700 italic">
              &ldquo;{thankNote}&rdquo;
            </blockquote>
          )}
        </div>

        {/* Footer Signature & Verification */}
        <div className="mt-6 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Thanked by</p>
            <p className="text-sm font-semibold text-slate-900">{juniorName}</p>
            {juniorCollege && <p className="text-xs text-slate-500">{juniorCollege}</p>}
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-mono-tabular text-slate-600">
              ID: {certificateCode}
              {pointsAwarded ? ` · +${pointsAwarded} pts` : ''}
            </p>
            <p className="text-xs text-slate-500 tabular-nums mt-0.5">Issued {issuedDate}</p>
          </div>
        </div>
      </div>

      {onPrint && !isPreview && (
        <div className="no-print mt-4 flex justify-end">
          <button
            type="button"
            onClick={onPrint}
            className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>
      )}
    </div>
  );
};
