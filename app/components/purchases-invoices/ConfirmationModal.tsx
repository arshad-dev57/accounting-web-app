'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';

interface ConfirmationModalProps {
  title: string;
  message: string;
  confirmLabel: string;
  confirmColor?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
  extraContent?: ReactNode;
}

export default function ConfirmationModal({
  title,
  message,
  confirmLabel,
  confirmColor = 'bg-red-500 hover:bg-red-600',
  onConfirm,
  onCancel,
  loading = false,
  extraContent = null,
}: ConfirmationModalProps) {
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 md:p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
        <div className="p-4 md:p-6">
          <div className="flex items-start gap-3 md:gap-4 mb-3 md:mb-4">
            <div className="w-10 h-10 md:w-12 md:h-12 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 md:w-6 md:h-6 text-red-600" />
            </div>
            <div>
              <h3 className="text-lg md:text-xl font-bold text-gray-900">{title}</h3>
              <p className="text-xs md:text-sm text-gray-500 mt-1">{message}</p>
            </div>
          </div>
          {extraContent}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 mt-4 md:mt-6">
            <button
              onClick={onCancel}
              disabled={loading}
              className="px-4 md:px-5 py-2 text-xs md:text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition-all disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={loading}
              className={`px-4 md:px-5 py-2 text-xs md:text-sm font-semibold text-white rounded-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2 ${confirmColor}`}
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
