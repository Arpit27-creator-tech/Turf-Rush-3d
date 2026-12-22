import React, { useState } from 'react';
import { CheckCircle2, Gift, XCircle } from 'lucide-react';
import { soundFx } from '../audio/soundFx';
import { redeemCode, type Reward } from '../utils/redeemCodes';

interface RedeemCodeBoxProps {
  onGrantReward: (reward: Reward) => void;
}

export const RedeemCodeBox: React.FC<RedeemCodeBoxProps> = ({ onGrantReward }) => {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundFx.unlock();
    soundFx.playUiClick();

    const result = redeemCode(input);
    if (!result.ok) {
      setFeedback({ ok: false, text: result.error });
      return;
    }

    onGrantReward(result.reward);
    setFeedback({ ok: true, text: `Unlocked: ${result.reward.label}!` });
    setInput('');
  };

  return (
    <div className="clay-surface rounded-2xl p-3.5 text-slate-900">
      <div className="flex items-center gap-2 mb-2">
        <Gift className="w-4 h-4 text-amber-500 shrink-0" />
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Redeem Code
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          maxLength={24}
          onChange={(e) => {
            setInput(e.target.value);
            if (feedback) setFeedback(null);
          }}
          placeholder="ENTER CODE"
          aria-label="Redeem code"
          className="flex-1 min-w-0 px-3 py-2 rounded-xl clay-input text-slate-900 placeholder-slate-400 font-mono text-xs font-bold uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-sky-500/30"
        />
        <button
          type="submit"
          className="arcade-btn-primary px-4 py-2 rounded-xl font-extrabold text-xs uppercase tracking-wide cursor-pointer shrink-0"
        >
          Claim
        </button>
      </form>

      {feedback && (
        <div
          className={`mt-2 flex items-center gap-1.5 text-[11px] font-bold ${
            feedback.ok ? 'text-emerald-600' : 'text-rose-600'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <XCircle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};
