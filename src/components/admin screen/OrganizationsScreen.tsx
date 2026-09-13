import React, { useState, useEffect } from "react";
import {
  Building2,
  Search,
  RefreshCw,
  Loader2,
  Users,
  Clock,
  ShieldCheck,
  CalendarDays,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface OrgItem {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  currency?: string;
  member_count: number;
  admin_name?: string;
}

export default function OrganizationsScreen() {
  const [loading, setLoading] = useState(true);
  const [orgList, setOrgList] = useState<OrgItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const fetchOrganizations = async () => {
    setLoading(true);
    try {
      // Try SECURITY DEFINER RPC first to bypass RLS
      console.log("[OrganizationsScreen] Calling get_admin_all_organizations RPC...");
      const { data: rpcOrgs, error: rpcErr } = await supabase.rpc("get_admin_all_organizations" as any);

      console.log("[OrganizationsScreen] RPC result:", { count: rpcOrgs?.length, rpcErr });

      if (!rpcErr && rpcOrgs && Array.isArray(rpcOrgs) && rpcOrgs.length > 0) {
        const formatted: OrgItem[] = rpcOrgs.map((o: any) => ({
          id: o.id,
          name: o.name || "Unnamed Organization",
          created_at: o.created_at,
          updated_at: o.updated_at || o.created_at,
          currency: o.currency || "GHS",
          member_count: Number(o.member_count) || 0,
          admin_name: o.admin_name || "—",
        }));
        setOrgList(formatted);
        setLoading(false);
        return;
      }

      if (rpcErr) {
        console.error("[OrganizationsScreen] Orgs RPC error:", rpcErr.message);
      }

      // Fallback: Use get_admin_user_directory to build org data with member counts
      console.warn("[OrganizationsScreen] Trying user directory RPC as fallback...");
      const { data: userDir, error: userDirErr } = await supabase.rpc("get_admin_user_directory" as any);

      if (!userDirErr && userDir && Array.isArray(userDir) && userDir.length > 0) {
        // Group users by organization
        const orgMap = new Map<string, OrgItem>();
        for (const u of userDir) {
          const orgId = u.organization_id;
          if (!orgId) continue;
          if (!orgMap.has(orgId)) {
            orgMap.set(orgId, {
              id: orgId,
              name: u.organization_name || "Unnamed Organization",
              created_at: u.created_at,
              updated_at: u.created_at,
              currency: "GHS",
              member_count: 0,
              admin_name: "—",
            });
          }
          const org = orgMap.get(orgId)!;
          org.member_count += 1;
          if ((u.role === "admin" || u.role === "super_admin") && org.admin_name === "—") {
            org.admin_name = u.full_name || u.email || "Admin";
          }
        }

        // Also fetch org details for currency
        const { data: orgDetails } = await supabase
          .from("organizations")
          .select("id, currency")
          .in("id", Array.from(orgMap.keys()));

        if (orgDetails) {
          for (const od of orgDetails) {
            const org = orgMap.get(od.id);
            if (org && (od as any).currency) {
              org.currency = (od as any).currency;
            }
          }
        }

        const formatted = Array.from(orgMap.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        setOrgList(formatted);
        setLoading(false);
        return;
      }

      // Final fallback: standard query (RLS-restricted)
      console.warn("[OrganizationsScreen] Falling back to standard organizations query");
      const { data: orgs, error: orgErr } = await supabase
        .from("organizations")
        .select("*")
        .order("created_at", { ascending: false });

      if (orgErr) throw orgErr;

      const formatted: OrgItem[] = (orgs || []).map((o: any) => ({
        id: o.id,
        name: o.name || "Unnamed Organization",
        created_at: o.created_at,
        updated_at: o.updated_at || o.created_at,
        currency: o.currency || "GHS",
        member_count: 0,
        admin_name: "—",
      }));
      setOrgList(formatted);
    } catch (err: any) {
      console.error("[OrganizationsScreen] Error:", err);
      toast.error(err.message || "Failed to load organizations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrganizations();

    const channel = supabase
      .channel("admin-orgs-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "organizations" },
        () => fetchOrganizations()
      )
      .subscribe();

    const interval = setInterval(() => {
      fetchOrganizations();
    }, 15000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, []);

  const filteredOrgs = orgList.filter((o) =>
    o.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    o.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (o.admin_name && o.admin_name.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-8 font-sans p-2 sm:p-4 text-[#010101]">
      {/* ─── HEADER ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e6e4dc] pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#fcdcc5] bg-[#fff8f5] text-[#7c2d12] text-xs font-bold mb-2">
            <Building2 className="w-3.5 h-3.5 text-[#e8562a]" />
            <span>Super Admin</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#010101]">
            All Organizations
          </h1>
          <p className="text-xs sm:text-sm text-[#525252] mt-1 font-normal">
            View all registered organizations and their details across the platform.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={fetchOrganizations}
            variant="outline"
            size="sm"
            className="rounded-full border-[#d4d4d4] hover:bg-neutral-100 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* ─── STATS CARDS ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">
            <span>Total Organizations</span>
            <div className="w-8 h-8 rounded-xl bg-[#e8562a]/10 text-[#e8562a] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#010101] tracking-tight">
            {loading ? "..." : orgList.length}
          </div>
          <div className="text-[11px] text-[#525252] mt-1 flex items-center gap-1 font-medium">
            <span className="text-[#16a34a] font-bold">Live</span> registered workspaces
          </div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">
            <span>Total Members</span>
            <div className="w-8 h-8 rounded-xl bg-[#0ba4db]/10 text-[#0ba4db] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#010101] tracking-tight">
            {loading ? "..." : orgList.reduce((acc, o) => acc + o.member_count, 0)}
          </div>
          <div className="text-[11px] text-[#525252] mt-1 flex items-center gap-1 font-medium">
            Across all organizations
          </div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">
            <span>Latest Signup</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-extrabold text-[#010101] tracking-tight truncate">
            {loading
              ? "..."
              : orgList.length > 0
                ? new Date(orgList[0].created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : "—"}
          </div>
          <div className="text-[11px] text-[#525252] mt-1 flex items-center gap-1 font-medium">
            Most recent organization
          </div>
        </div>
      </div>

      {/* ─── ORGANIZATIONS TABLE ─── */}
      <div className="bg-white border border-[#e6e4dc] rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-[#010101] tracking-tight">Registered Organizations</h3>
            <p className="text-xs text-[#737373]">All workspaces created on the platform.</p>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search organization..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border border-[#e6e4dc] rounded-full text-xs bg-white text-[#010101] focus:outline-none focus:ring-2 focus:ring-[#e8562a] w-48 sm:w-64"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-[#e6e4dc]">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-[#faf9f5] border-b border-[#e6e4dc] text-[#737373] uppercase tracking-wider font-bold text-[10px]">
              <tr>
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Owner / Admin</th>
                <th className="py-3 px-4">Members</th>
                <th className="py-3 px-4">Currency</th>
                <th className="py-3 px-4">Created</th>
                <th className="py-3 px-4 text-right">Org ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e4dc] text-[#010101]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-neutral-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#e8562a]" />
                    <span>Loading organizations...</span>
                  </td>
                </tr>
              ) : filteredOrgs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-neutral-500 font-medium">
                    No organizations match your search.
                  </td>
                </tr>
              ) : (
                filteredOrgs.map((org) => (
                  <tr key={org.id} className="hover:bg-neutral-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-orange-100 text-[#e8562a] font-bold text-xs flex items-center justify-center shrink-0">
                          {org.name.charAt(0).toUpperCase()}
                        </div>
                        <p className="font-bold text-[#010101] text-xs">{org.name}</p>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-semibold text-[#404040]">
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#737373]" />
                        <span>{org.admin_name}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 uppercase tracking-wider">
                        <Users className="w-3 h-3" />
                        {org.member_count}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-[#525252] font-semibold">
                      {org.currency}
                    </td>

                    <td className="py-3.5 px-4 text-[#525252]">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#737373]" />
                        <span>{new Date(org.created_at).toLocaleDateString()}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono text-[10px] text-[#737373]">
                      {org.id}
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
