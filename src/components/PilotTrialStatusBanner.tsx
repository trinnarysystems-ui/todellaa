import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, MessageSquareHeart, X, Loader2, CheckCircle2, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";

function recommendPackage(userCount: number, monthlyCustomers: number) {
  if (userCount > 10 || monthlyCustomers > 1000) {
    return { name: "Enterprise", priceLabel: "From GHS 600/month" };
  }
  if (userCount > 5 || monthlyCustomers > 300) {
    return { name: "Business", priceLabel: "GHS 400/month" };
  }
  if (userCount > 2 || monthlyCustomers > 100) {
    return { name: "Professional", priceLabel: "GHS 250/month" };
  }
  if (monthlyCustomers > 50) {
    return { name: "Standard", priceLabel: "GHS 150/month" };
  }
  return { name: "Basic", priceLabel: "GHS 100/month" };
}

export function PilotTrialStatusBanner() {
  const { organization, user } = useAuth();
  const qc = useQueryClient();
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    usageFrequency: "Daily",
    featuresUsed: [] as string[],
    whatBecameEasier: "",
    reducedCheckingTime: "Yes, significantly",
    helpedIdentifyBalances: "Yes",
    whatDoesntWork: "",
    whatWouldChange: "",
    wouldContinue: "Yes",
    preferredPackage: "Standard (GHS 150/month)",
    reasonablePriceRange: "GHS 100–149",
  });

  const { data: trialInfo } = useQuery({
    queryKey: ["pilot-trial-status", organization?.id],
    enabled: !!organization?.id,
    queryFn: async () => {
      const client = supabase as any;
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const [{ data: orgRow }, { count: teamCount }, { count: custCount }, { data: existingSurvey }] =
        await Promise.all([
          client
            .from("organizations")
            .select("trial_starts_at, trial_ends_at")
            .eq("id", organization!.id)
            .maybeSingle(),
          client
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", organization!.id),
          client
            .from("customers")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", organization!.id)
            .gte("created_at", thirtyDaysAgo),
          client
            .from("pilot_feedback_surveys")
            .select("id")
            .eq("organization_id", organization!.id)
            .limit(1)
            .maybeSingle(),
        ]);

      return {
        trialStartsAt: orgRow?.trial_starts_at as string | null,
        trialEndsAt: orgRow?.trial_ends_at as string | null,
        teamCount: teamCount ?? 1,
        monthlyCustomers: custCount ?? 0,
        hasSubmittedFeedback: !!existingSurvey?.id,
      };
    },
  });

  if (!organization?.id || !trialInfo) return null;

  const now = Date.now();
  const startMs = trialInfo.trialStartsAt ? new Date(trialInfo.trialStartsAt).getTime() : now;
  const endMs = trialInfo.trialEndsAt
    ? new Date(trialInfo.trialEndsAt).getTime()
    : startMs + 60 * 24 * 60 * 60 * 1000;

  const daysElapsed = Math.floor((now - startMs) / (24 * 60 * 60 * 1000));
  const daysRemaining = Math.max(0, Math.ceil((endMs - now) / (24 * 60 * 60 * 1000)));
  const showFeedbackPrompt = daysElapsed >= 42 && !trialInfo.hasSubmittedFeedback;
  const showPackageRecommendation = daysRemaining <= 14;
  const recommended = recommendPackage(trialInfo.teamCount, trialInfo.monthlyCustomers);

  const toggleFeature = (feat: string) => {
    setForm((prev) => ({
      ...prev,
      featuresUsed: prev.featuresUsed.includes(feat)
        ? prev.featuresUsed.filter((f) => f !== feat)
        : [...prev.featuresUsed, feat],
    }));
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !organization?.id) return;
    setSubmitting(true);
    try {
      const { error } = await (supabase as any).from("pilot_feedback_surveys").insert([
        {
          organization_id: organization.id,
          user_id: user.id,
          usage_frequency: form.usageFrequency,
          features_used: form.featuresUsed,
          what_became_easier: form.whatBecameEasier,
          reduced_checking_time: form.reducedCheckingTime,
          helped_identify_balances: form.helpedIdentifyBalances,
          what_doesnt_work: form.whatDoesntWork,
          what_would_change: form.whatWouldChange,
          would_continue: form.wouldContinue,
          preferred_package: form.preferredPackage,
          reasonable_price_range: form.reasonablePriceRange,
        },
      ]);
      if (error) throw error;
      toast.success("Thank you! Your TODELLAA feedback has been saved.");
      setSurveyOpen(false);
      qc.invalidateQueries({ queryKey: ["pilot-trial-status", organization.id] });
    } catch (err: any) {
      toast.error(err?.message || "Could not submit feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {(showPackageRecommendation || showFeedbackPrompt) && (
        <div className="rounded-2xl border border-[#fcdcc5] bg-[#fff8f5] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#e8562a]/10 text-[#e8562a] flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div className="space-y-1 text-xs">
              {showPackageRecommendation ? (
                <>
                  <p className="font-bold text-[#010101] text-sm">
                    Your Early Access period ends on {formatDate(new Date(endMs))}.
                  </p>
                  <p className="text-[#525252]">
                    Based on your usage ({trialInfo.teamCount} users, {trialInfo.monthlyCustomers} customers/mo), we recommend the{" "}
                    <strong className="text-[#e8562a]">
                      {recommended.name} package at {recommended.priceLabel}
                    </strong>{" "}
                    if you'd like to continue using TODELLAA.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold text-[#010101] text-sm">
                    How is TODELLAA working for you?
                  </p>
                  <p className="text-[#525252]">
                    You're 6 weeks into your free trial. Share quick feedback to help us improve TODELLAA.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!trialInfo.hasSubmittedFeedback && (
              <Button
                type="button"
                size="sm"
                onClick={() => setSurveyOpen(true)}
                className="rounded-full bg-[#e8562a] hover:bg-[#d44820] text-white text-xs font-bold gap-1.5 cursor-pointer"
              >
                <MessageSquareHeart className="h-3.5 w-3.5" />
                <span>Share Feedback</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {surveyOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitFeedback}
            className="bg-white rounded-3xl max-w-2xl w-full border border-neutral-200 shadow-2xl p-6 sm:p-8 space-y-5 max-h-[85vh] overflow-y-auto relative my-8 text-[#010101]"
          >
            <button
              type="button"
              onClick={() => setSurveyOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#e8562a]">
                TODELLAA User Feedback Survey
              </span>
              <h3 className="text-xl font-extrabold mt-1">How is Todellaa working for you?</h3>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 border-b pb-1">Usage</h4>
              <div>
                <label className="text-xs font-bold block mb-1">How often do you use Todellaa?</label>
                <select
                  value={form.usageFrequency}
                  onChange={(e) => setForm({ ...form, usageFrequency: e.target.value })}
                  className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs bg-white"
                >
                  <option>Daily</option>
                  <option>Several times a week</option>
                  <option>Weekly</option>
                  <option>Occasionally</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1.5">Which features do you use?</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    "Customers",
                    "Invoices",
                    "Payment recording",
                    "Reconciliation",
                    "Balance tracking",
                    "Reports",
                  ].map((feat) => (
                    <label key={feat} className="flex items-center gap-2 text-xs bg-neutral-50 p-2 rounded-lg border cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.featuresUsed.includes(feat)}
                        onChange={() => toggleFeature(feat)}
                      />
                      <span>{feat}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 border-b pb-1">Impact</h4>
              <div>
                <label className="text-xs font-bold block mb-1">What has become easier?</label>
                <textarea
                  rows={2}
                  value={form.whatBecameEasier}
                  onChange={(e) => setForm({ ...form, whatBecameEasier: e.target.value })}
                  className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Has Todellaa reduced the time spent checking payments?</label>
                  <select
                    value={form.reducedCheckingTime}
                    onChange={(e) => setForm({ ...form, reducedCheckingTime: e.target.value })}
                    className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs bg-white"
                  >
                    <option>Yes, significantly</option>
                    <option>Yes, somewhat</option>
                    <option>Not sure yet</option>
                    <option>No</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Has it helped you identify outstanding balances?</label>
                  <select
                    value={form.helpedIdentifyBalances}
                    onChange={(e) => setForm({ ...form, helpedIdentifyBalances: e.target.value })}
                    className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs bg-white"
                  >
                    <option>Yes</option>
                    <option>Somewhat</option>
                    <option>No</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 border-b pb-1">Problems</h4>
              <div>
                <label className="text-xs font-bold block mb-1">What doesn't work well?</label>
                <textarea
                  rows={2}
                  value={form.whatDoesntWork}
                  onChange={(e) => setForm({ ...form, whatDoesntWork: e.target.value })}
                  className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">What would you change?</label>
                <textarea
                  rows={2}
                  value={form.whatWouldChange}
                  onChange={(e) => setForm({ ...form, whatWouldChange: e.target.value })}
                  className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs"
                />
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 border-b pb-1">Future & Pricing</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Would you continue using Todellaa after the free period?</label>
                  <select
                    value={form.wouldContinue}
                    onChange={(e) => setForm({ ...form, wouldContinue: e.target.value })}
                    className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs bg-white"
                  >
                    <option>Yes</option>
                    <option>Maybe</option>
                    <option>No</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Which package would best suit your organisation?</label>
                  <select
                    value={form.preferredPackage}
                    onChange={(e) => setForm({ ...form, preferredPackage: e.target.value })}
                    className="w-full rounded-xl border border-neutral-300 p-2.5 text-xs bg-white"
                  >
                    <option>Basic (GHS 100/month)</option>
                    <option>Standard (GHS 150/month)</option>
                    <option>Professional (GHS 250/month)</option>
                    <option>Business (GHS 400/month)</option>
                    <option>Enterprise (From GHS 600/month)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1.5">
                  For the level of use your organisation requires, what monthly price would you consider reasonable?
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    "Less than GHS 100",
                    "GHS 100–149",
                    "GHS 150–249",
                    "GHS 250–399",
                    "GHS 400–599",
                    "GHS 600+",
                  ].map((range) => (
                    <button
                      key={range}
                      type="button"
                      onClick={() => setForm({ ...form, reasonablePriceRange: range })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        form.reasonablePriceRange === range
                          ? "bg-[#e8562a] text-white border-[#e8562a]"
                          : "bg-white text-neutral-700 border-neutral-300"
                      }`}
                    >
                      {range}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t">
              <Button type="button" variant="outline" onClick={() => setSurveyOpen(false)} className="rounded-xl text-xs">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#e8562a] hover:bg-[#d44820] text-white text-xs font-bold gap-1.5"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Submit Feedback</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
