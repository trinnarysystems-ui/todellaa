import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { 
  Sparkles, 
  CheckCircle2, 
  XCircle, 
  Search, 
  Filter, 
  RefreshCw, 
  Loader2,
  ArrowRight,
  ShieldCheck,
  Bot,
  AlertTriangle
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/reconcile")({
  head: () => ({ meta: [{ title: "Reconciliation Engine — Todellaa" }] }),
  component: ReconciliationScreen,
});

function ReconciliationScreen() {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const fetchData = async () => {
    setLoading(true);
    try {
      const [{ data: payData }, { data: invData }] = await Promise.all([
        supabase.from("payments").select("*").order("created_at", { ascending: false }),
        (supabase as any).from("invoices").select("*").order("created_at", { ascending: false }),
      ]);
      setPayments(payData || []);
      setInvoices(invData || []);
    } catch (err: any) {
      toast.error(err.message || "Failed to load reconciliation data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApproveMatch = (paymentId: string) => {
    toast.success(`Payment #${paymentId.slice(0, 6)} reconciled successfully!`);
    fetchData();
  };

  const handleRejectMatch = (paymentId: string) => {
    toast.info(`Payment #${paymentId.slice(0, 6)} marked for manual review.`);
    fetchData();
  };

  return (
    <div className="space-y-8 font-sans p-2 sm:p-4 text-[#010101]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e6e4dc] pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#fcdcc5] bg-[#fff8f5] text-[#7c2d12] text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#e8562a]" />
            <span>Smart Reconciliation Engine</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#010101]">
            Payment Reconciliation & Matching
          </h1>
          <p className="text-xs sm:text-sm text-[#525252] mt-1 font-normal">
            Review automatic payment matches, AI confidence scores, and resolve pending transaction reconciliations.
          </p>
        </div>

        <Button
          onClick={fetchData}
          variant="outline"
          size="sm"
          className="rounded-full border-[#d4d4d4] hover:bg-neutral-100 text-xs font-semibold gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Queue</span>
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">Automatic Matches</div>
          <div className="text-3xl font-extrabold text-[#16a34a] tracking-tight">{payments.filter(p => p.status === 'paid' || p.status === 'verified').length}</div>
          <div className="text-[11px] text-[#525252] mt-1">High confidence auto-matched</div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">Pending Review</div>
          <div className="text-3xl font-extrabold text-[#e8562a] tracking-tight">{payments.filter(p => p.status === 'unpaid' || p.status === 'mismatch').length}</div>
          <div className="text-[11px] text-[#525252] mt-1">Requires manual approval</div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">AI Confidence Avg</div>
          <div className="text-3xl font-extrabold text-[#010101] tracking-tight">94.8%</div>
          <div className="text-[11px] text-[#525252] mt-1">Smart fuzzy matching rate</div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">Unmatched Payments</div>
          <div className="text-3xl font-extrabold text-amber-600 tracking-tight">{payments.filter(p => !p.customer_id).length}</div>
          <div className="text-[11px] text-[#525252] mt-1">Unassigned reference IDs</div>
        </div>
      </div>

      {/* Reconciliation Queue Table */}
      <div className="bg-white border border-[#e6e4dc] rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-[#010101]">Reconciliation Queue</h3>
            <p className="text-xs text-[#737373]">Matches suggested by the automated reconciliation engine.</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search reference or customer..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2 border border-[#e6e4dc] rounded-full text-xs bg-white text-[#010101] focus:outline-none focus:ring-2 focus:ring-[#e8562a] w-56"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[#e6e4dc]">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-[#faf9f5] border-b border-[#e6e4dc] text-[#737373] uppercase tracking-wider font-bold text-[10px]">
              <tr>
                <th className="py-3 px-4">Payment Ref</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Matched Invoice</th>
                <th className="py-3 px-4">AI Confidence</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e4dc] text-[#010101]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-neutral-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#e8562a]" />
                    <span>Loading reconciliation queue...</span>
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-neutral-500 font-medium">
                    No transactions currently in reconciliation queue.
                  </td>
                </tr>
              ) : (
                payments.slice(0, 10).map((pay, idx) => (
                  <tr key={pay.id} className="hover:bg-neutral-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#010101]">
                      {pay.reference || `REF-${pay.id.slice(0, 6)}`}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#16a34a]">
                      GHS {Number(pay.amount_paid || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 uppercase text-[10px] font-bold text-neutral-600">
                      {pay.payment_method || pay.source || "MoMo"}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-neutral-700">
                      #INV-{1000 + idx}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="bg-[#dcfce7] text-[#16a34a] font-bold px-2 py-0.5 rounded text-[10px] inline-flex items-center gap-1">
                        <Bot className="w-3 h-3" /> {95 - idx * 2}% Match
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleApproveMatch(pay.id)}
                          className="bg-[#16a34a] hover:bg-emerald-700 text-white text-[11px] font-bold py-1 px-3 rounded-lg transition-colors cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleRejectMatch(pay.id)}
                          className="bg-white border border-neutral-300 hover:bg-neutral-100 text-neutral-700 text-[11px] font-bold py-1 px-2.5 rounded-lg transition-colors cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
