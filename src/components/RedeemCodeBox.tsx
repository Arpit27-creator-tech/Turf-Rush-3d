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
    <div className="rounded-2xl bg-slate-900/95 border border-white/15 p-3.5 text-white shadow-inner">
      <div className="flex items-center gap-2 mb-2">
        <Gift className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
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
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950/90 border border-white/15 text-white placeholder-slate-500 font-mono text-xs font-bold uppercase tracking-widest focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:brightness-110 active:translate-y-[1px] text-white font-extrabold text-xs uppercase tracking-wide shadow-[0_2px_0_#047857] transition cursor-pointer shrink-0"
        >
          Claim
        </button>
      </form>

      {feedback && (
        <div
          className={`mt-2 flex items-center gap-1.5 text-[11px] font-bold ${
            feedback.ok ? 'text-emerald-400' : 'text-rose-400'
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
